import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { sessions, messages } from "@/lib/db/schema";
import { desc, eq, asc, count, sql } from "drizzle-orm";

/**
 * GET /api/sessions — List all sessions with message counts and token totals
 */
export async function GET(request: NextRequest) {
  try {
    const db = getDb();

    const allSessions = await db
      .select({
        id: sessions.id,
        stage: sessions.stage,
        intentScore: sessions.intentScore,
        skinProfile: sessions.skinProfile,
        turnCount: sessions.turnCount,
        totalTokens: sessions.totalTokens,
        createdAt: sessions.createdAt,
        lastActiveAt: sessions.lastActiveAt,
        messageCount: count(messages.id),
      })
      .from(sessions)
      .leftJoin(messages, eq(sessions.id, messages.sessionId))
      .groupBy(sessions.id)
      .orderBy(desc(sessions.lastActiveAt));

    return NextResponse.json({ sessions: allSessions });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch sessions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
