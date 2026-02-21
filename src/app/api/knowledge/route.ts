import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { knowledgeDocuments, knowledgeChunks, products } from "@/lib/db/schema";
import { ingestDocument } from "@/lib/rag/ingest";
import { desc, eq, count } from "drizzle-orm";
import { z } from "zod/v4";

const createDocumentSchema = z.object({
  title: z.string().min(1).max(255),
  content: z.string().min(10),
  type: z.enum(["product", "article"]).default("article"),
  productId: z.string().uuid().optional(),
});

/**
 * GET /api/knowledge — List all knowledge documents
 */
export async function GET() {
  try {
    const db = getDb();

    const docs = await db
      .select({
        id: knowledgeDocuments.id,
        title: knowledgeDocuments.title,
        type: knowledgeDocuments.type,
        productId: knowledgeDocuments.productId,
        productName: products.name,
        createdAt: knowledgeDocuments.createdAt,
        updatedAt: knowledgeDocuments.updatedAt,
        chunkCount: count(knowledgeChunks.id),
      })
      .from(knowledgeDocuments)
      .leftJoin(
        knowledgeChunks,
        eq(knowledgeDocuments.id, knowledgeChunks.documentId),
      )
      .leftJoin(products, eq(knowledgeDocuments.productId, products.id))
      .groupBy(knowledgeDocuments.id, products.name)
      .orderBy(desc(knowledgeDocuments.createdAt));

    return NextResponse.json({ documents: docs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch documents";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/knowledge — Create a new knowledge document (chunk + embed)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createDocumentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const { title, content, type, productId } = parsed.data;
    const result = await ingestDocument(title, content, type, productId);

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create document";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
