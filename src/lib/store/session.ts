// ─── Session Store (PostgreSQL) ───────────────────────────────────────

import { eq, asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sessions, messages } from "@/lib/db/schema";
import type { SessionState, ChatMessage, TokenUsage } from "@/types/chat";
import { logger } from "@/lib/obs/logger";

const CIRCUIT_WINDOW_MS = 2 * 60 * 1000; // 2 minutes
const CIRCUIT_THRESHOLD = 2;
const CIRCUIT_COOLDOWN_MS = 60 * 1000; // 1 minute

// ─── Helpers ───────────────────────────────────────────────────────────

function rowToSessionState(
  row: typeof sessions.$inferSelect,
  msgs: ChatMessage[],
): SessionState {
  return {
    stage: row.stage as SessionState["stage"],
    intentScore: row.intentScore,
    skinProfile: row.skinProfile as SessionState["skinProfile"],
    painPoints: (row.painPoints as string[]) ?? [],
    objections: (row.objections as string[]) ?? [],
    summary: row.summary ?? "",
    totalTokens: row.totalTokens,
    errorCount: row.errorCount,
    messages: msgs,
    turnCount: row.turnCount,
    lastTurnUsage: (row.lastTurnUsage as TokenUsage) ?? {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    },
    sessionUsageTotal: (row.sessionUsageTotal as TokenUsage) ?? {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    },
    createdAt: row.createdAt.getTime(),
    lastActiveAt: row.lastActiveAt.getTime(),
    lastErrorAt: row.lastErrorAt ?? 0,
    circuitOpen: row.circuitOpen,
    lastRequestId: row.lastRequestId ?? null,
    lastResponse: row.lastResponse ?? null,
  };
}

// ─── Public API ────────────────────────────────────────────────────────

export async function getSession(id: string): Promise<SessionState | null> {
  const db = getDb();

  const [row] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.id, id))
    .limit(1);

  if (!row) return null;

  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.sessionId, id))
    .orderBy(asc(messages.createdAt));

  const chatMessages: ChatMessage[] = msgs.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
    timestamp: m.createdAt.getTime(),
  }));

  return rowToSessionState(row, chatMessages);
}

export async function getOrCreateSession(id: string): Promise<SessionState> {
  const existing = await getSession(id);
  if (existing) return existing;

  const db = getDb();

  const [row] = await db.insert(sessions).values({ id }).returning();

  logger.info({ sessionId: id }, "New session created in DB");

  return rowToSessionState(row, []);
}

export async function updateSession(
  id: string,
  patch: Partial<SessionState>,
): Promise<SessionState> {
  const db = getDb();

  // Build the DB update object from the patch
  const dbPatch: Record<string, unknown> = {
    lastActiveAt: new Date(),
  };

  if (patch.stage !== undefined) dbPatch.stage = patch.stage;
  if (patch.intentScore !== undefined) dbPatch.intentScore = patch.intentScore;
  if (patch.skinProfile !== undefined) dbPatch.skinProfile = patch.skinProfile;
  if (patch.painPoints !== undefined) dbPatch.painPoints = patch.painPoints;
  if (patch.objections !== undefined) dbPatch.objections = patch.objections;
  if (patch.summary !== undefined) dbPatch.summary = patch.summary;
  if (patch.turnCount !== undefined) dbPatch.turnCount = patch.turnCount;
  if (patch.totalTokens !== undefined) dbPatch.totalTokens = patch.totalTokens;
  if (patch.lastTurnUsage !== undefined)
    dbPatch.lastTurnUsage = patch.lastTurnUsage;
  if (patch.sessionUsageTotal !== undefined)
    dbPatch.sessionUsageTotal = patch.sessionUsageTotal;
  if (patch.errorCount !== undefined) dbPatch.errorCount = patch.errorCount;
  if (patch.circuitOpen !== undefined) dbPatch.circuitOpen = patch.circuitOpen;
  if (patch.lastErrorAt !== undefined) dbPatch.lastErrorAt = patch.lastErrorAt;
  if (patch.lastRequestId !== undefined)
    dbPatch.lastRequestId = patch.lastRequestId;
  if (patch.lastResponse !== undefined)
    dbPatch.lastResponse = patch.lastResponse;

  await db.update(sessions).set(dbPatch).where(eq(sessions.id, id));

  // If messages were passed, insert new ones
  if (patch.messages && patch.messages.length > 0) {
    // Get existing message count to know which are new
    const existingMsgs = await db
      .select()
      .from(messages)
      .where(eq(messages.sessionId, id));

    const newMessages = patch.messages.slice(existingMsgs.length);

    if (newMessages.length > 0) {
      await db.insert(messages).values(
        newMessages.map((m) => ({
          sessionId: id,
          role: m.role,
          content: m.content,
          createdAt: new Date(m.timestamp),
        })),
      );
    }
  }

  return (await getSession(id))!;
}

/**
 * Save an assistant message with prompt snapshot and token data.
 */
export async function saveAssistantMessage(
  sessionId: string,
  content: string,
  opts: {
    systemPrompt?: string;
    developerPrompt?: string;
    inputTokens?: number;
    outputTokens?: number;
  } = {},
): Promise<void> {
  const db = getDb();
  await db.insert(messages).values({
    sessionId,
    role: "assistant",
    content,
    systemPrompt: opts.systemPrompt ?? null,
    developerPrompt: opts.developerPrompt ?? null,
    inputTokens: opts.inputTokens ?? null,
    outputTokens: opts.outputTokens ?? null,
  });
}

export async function addTokenUsage(
  id: string,
  turnUsage: TokenUsage,
): Promise<SessionState> {
  const session = await getOrCreateSession(id);

  const newTotal: TokenUsage = {
    inputTokens: session.sessionUsageTotal.inputTokens + turnUsage.inputTokens,
    outputTokens:
      session.sessionUsageTotal.outputTokens + turnUsage.outputTokens,
    totalTokens: session.sessionUsageTotal.totalTokens + turnUsage.totalTokens,
  };

  return updateSession(id, {
    lastTurnUsage: turnUsage,
    sessionUsageTotal: newTotal,
    totalTokens: newTotal.totalTokens,
  });
}

// ─── Circuit Breaker ───────────────────────────────────────────────────

export async function recordError(id: string): Promise<SessionState> {
  const session = await getOrCreateSession(id);
  const now = Date.now();

  let errorCount = session.errorCount;
  if (now - session.lastErrorAt > CIRCUIT_WINDOW_MS) {
    errorCount = 0;
  }
  errorCount++;

  const circuitOpen = errorCount >= CIRCUIT_THRESHOLD;

  return updateSession(id, {
    errorCount,
    lastErrorAt: now,
    circuitOpen,
  });
}

export async function isCircuitOpen(id: string): Promise<boolean> {
  const session = await getSession(id);
  if (!session || !session.circuitOpen) return false;

  if (Date.now() - session.lastErrorAt > CIRCUIT_COOLDOWN_MS) {
    await updateSession(id, {
      circuitOpen: false,
      errorCount: 0,
    });
    return false;
  }

  return true;
}

export async function resetCircuit(id: string): Promise<void> {
  const session = await getSession(id);
  if (session) {
    await updateSession(id, {
      circuitOpen: false,
      errorCount: 0,
    });
  }
}
