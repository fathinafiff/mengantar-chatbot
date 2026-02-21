import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { sessions, messages } from "@/lib/db/schema";
import { eq, asc } from "drizzle-orm";

/**
 * GET /api/sessions/[id] — Get session detail with all messages, prompts, and token data
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const db = getDb();

    const [session] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, id))
      .limit(1);

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const msgs = await db
      .select({
        id: messages.id,
        role: messages.role,
        content: messages.content,
        inputTokens: messages.inputTokens,
        outputTokens: messages.outputTokens,
        systemPrompt: messages.systemPrompt,
        developerPrompt: messages.developerPrompt,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(eq(messages.sessionId, id))
      .orderBy(asc(messages.createdAt));

    return NextResponse.json({ session, messages: msgs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
