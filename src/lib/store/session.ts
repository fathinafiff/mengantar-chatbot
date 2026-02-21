// ─── Session Store (Redis with In-Memory Fallback) ────────────────────

import { Redis } from "@upstash/redis";
import type { SessionState, TokenUsage } from "@/types/chat";
import { logger } from "@/lib/obs/logger";

const SESSION_TTL_SECONDS = 30 * 60; // 30 minutes
const CIRCUIT_WINDOW_MS = 2 * 60 * 1000; // 2 minutes
const CIRCUIT_THRESHOLD = 2;
const CIRCUIT_COOLDOWN_MS = 60 * 1000; // 1 minute

// ─── Redis client (optional – falls back to in-memory) ─────────────────

let redis: Redis | null = null;

try {
  if (
    process.env.UPSTASH_REDIS_REST_URL &&
    process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    redis = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    });
    logger.info("Redis session store initialized");
  } else {
    logger.warn("No Upstash credentials – using in-memory session store");
  }
} catch (err) {
  logger.error({ err }, "Failed to initialize Redis");
}

// ─── In-Memory Fallback ────────────────────────────────────────────────

const memoryStore = new Map<string, SessionState>();

// Cleanup stale sessions every 5 min
if (typeof setInterval !== "undefined") {
  setInterval(
    () => {
      const now = Date.now();
      for (const [id, s] of memoryStore) {
        if (now - s.lastActiveAt > SESSION_TTL_SECONDS * 1000) {
          memoryStore.delete(id);
        }
      }
    },
    5 * 60 * 1000,
  );
}

// ─── Key helpers ───────────────────────────────────────────────────────

function redisKey(sessionId: string) {
  return `session:${sessionId}`;
}

function createBlankSession(id: string): SessionState {
  return {
    stage: "sapa",
    intentScore: 0,
    skinProfile: "unknown",
    painPoints: [],
    objections: [],
    summary: "",
    totalTokens: 0,
    errorCount: 0,
    messages: [],
    turnCount: 0,
    lastTurnUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
    sessionUsageTotal: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
    createdAt: Date.now(),
    lastActiveAt: Date.now(),
    lastErrorAt: 0,
    circuitOpen: false,
    lastRequestId: null,
    lastResponse: null,
  };
}

// ─── Public API ────────────────────────────────────────────────────────

export async function getSession(id: string): Promise<SessionState | null> {
  if (redis) {
    try {
      const data = await redis.get<SessionState>(redisKey(id));
      return data ?? null;
    } catch (err) {
      logger.error(
        { err, sessionId: id },
        "Redis GET failed, falling back to memory",
      );
    }
  }
  return memoryStore.get(id) ?? null;
}

export async function getOrCreateSession(id: string): Promise<SessionState> {
  const existing = await getSession(id);
  if (existing) return existing;
  const fresh = createBlankSession(id);
  await saveSession(id, fresh);
  return fresh;
}

export async function saveSession(
  id: string,
  state: SessionState,
): Promise<void> {
  state.lastActiveAt = Date.now();
  if (redis) {
    try {
      await redis.set(redisKey(id), state, { ex: SESSION_TTL_SECONDS });
      return;
    } catch (err) {
      logger.error(
        { err, sessionId: id },
        "Redis SET failed, falling back to memory",
      );
    }
  }
  memoryStore.set(id, state);
}

export async function updateSession(
  id: string,
  patch: Partial<SessionState>,
): Promise<SessionState> {
  const session = await getOrCreateSession(id);
  Object.assign(session, patch, { lastActiveAt: Date.now() });
  await saveSession(id, session);
  return session;
}

export async function addTokenUsage(
  id: string,
  turnUsage: TokenUsage,
): Promise<SessionState> {
  const session = await getOrCreateSession(id);
  session.lastTurnUsage = turnUsage;
  session.sessionUsageTotal = {
    inputTokens: session.sessionUsageTotal.inputTokens + turnUsage.inputTokens,
    outputTokens:
      session.sessionUsageTotal.outputTokens + turnUsage.outputTokens,
    totalTokens: session.sessionUsageTotal.totalTokens + turnUsage.totalTokens,
  };
  session.totalTokens = session.sessionUsageTotal.totalTokens;
  await saveSession(id, session);
  return session;
}

// ─── Circuit Breaker ───────────────────────────────────────────────────

export async function recordError(id: string): Promise<SessionState> {
  const session = await getOrCreateSession(id);
  const now = Date.now();

  if (now - session.lastErrorAt > CIRCUIT_WINDOW_MS) {
    session.errorCount = 0;
  }

  session.errorCount++;
  session.lastErrorAt = now;

  if (session.errorCount >= CIRCUIT_THRESHOLD) {
    session.circuitOpen = true;
  }

  await saveSession(id, session);
  return session;
}

export async function isCircuitOpen(id: string): Promise<boolean> {
  const session = await getSession(id);
  if (!session || !session.circuitOpen) return false;

  if (Date.now() - session.lastErrorAt > CIRCUIT_COOLDOWN_MS) {
    session.circuitOpen = false;
    session.errorCount = 0;
    await saveSession(id, session);
    return false;
  }

  return true;
}

export async function resetCircuit(id: string): Promise<void> {
  const session = await getSession(id);
  if (session) {
    session.circuitOpen = false;
    session.errorCount = 0;
    await saveSession(id, session);
  }
}
