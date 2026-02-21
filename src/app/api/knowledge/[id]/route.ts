import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { knowledgeDocuments, knowledgeChunks } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

/**
 * GET /api/knowledge/[id] — Get single document with chunks
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const db = getDb();

    const [doc] = await db
      .select()
      .from(knowledgeDocuments)
      .where(eq(knowledgeDocuments.id, id))
      .limit(1);

    if (!doc) {
      return NextResponse.json(
        { error: "Document not found" },
        { status: 404 },
      );
    }

    const chunks = await db
      .select({
        id: knowledgeChunks.id,
        content: knowledgeChunks.content,
        chunkIndex: knowledgeChunks.chunkIndex,
      })
      .from(knowledgeChunks)
      .where(eq(knowledgeChunks.documentId, id))
      .orderBy(knowledgeChunks.chunkIndex);

    return NextResponse.json({ document: doc, chunks });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch document";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * DELETE /api/knowledge/[id] — Delete document and all its chunks
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const db = getDb();

    const [deleted] = await db
      .delete(knowledgeDocuments)
      .where(eq(knowledgeDocuments.id, id))
      .returning({ id: knowledgeDocuments.id });

    if (!deleted) {
      return NextResponse.json(
        { error: "Document not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete document";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
