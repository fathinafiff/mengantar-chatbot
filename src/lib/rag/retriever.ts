import { getDb } from "@/lib/db";
import { knowledgeChunks, knowledgeDocuments } from "@/lib/db/schema";
import { generateEmbedding } from "./embeddings";
import { sql, cosineDistance, desc, eq } from "drizzle-orm";
import { logger } from "@/lib/obs/logger";

interface RetrievedChunk {
  content: string;
  documentTitle: string;
  documentType: string;
  similarity: number;
}

/**
 * Retrieve the most relevant knowledge chunks for a query using cosine similarity.
 */
export async function retrieveRelevantChunks(
  query: string,
  topK: number = 5,
): Promise<RetrievedChunk[]> {
  const db = getDb();

  // Generate embedding for the query
  const queryEmbedding = await generateEmbedding(query);

  // Cosine similarity search using pgvector
  const similarity = sql<number>`1 - (${cosineDistance(knowledgeChunks.embedding, queryEmbedding)})`;

  const results = await db
    .select({
      content: knowledgeChunks.content,
      documentTitle: knowledgeDocuments.title,
      documentType: knowledgeDocuments.type,
      similarity,
    })
    .from(knowledgeChunks)
    .innerJoin(
      knowledgeDocuments,
      eq(knowledgeChunks.documentId, knowledgeDocuments.id),
    )
    .orderBy(desc(similarity))
    .limit(topK);

  logger.info(
    {
      query: query.slice(0, 100),
      resultsCount: results.length,
      topSimilarity: results[0]?.similarity ?? 0,
    },
    "RAG retrieval completed",
  );

  return results;
}

/**
 * Format retrieved chunks into context string for the system prompt.
 */
export function formatChunksAsContext(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return "Tidak ada informasi relevan yang ditemukan di knowledge base.";
  }

  const lines = chunks.map((chunk, i) => {
    const source =
      chunk.documentType === "product" ? "📦 Produk" : "📄 Artikel";
    return `[${source}: ${chunk.documentTitle}]\n${chunk.content}`;
  });

  return `INFORMASI RELEVAN DARI KNOWLEDGE BASE:\n\n${lines.join("\n\n---\n\n")}`;
}
