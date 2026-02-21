import { getDb } from "@/lib/db";
import { knowledgeDocuments, knowledgeChunks } from "@/lib/db/schema";
import { generateEmbeddings } from "./embeddings";
import { logger } from "@/lib/obs/logger";

const MAX_CHUNK_LENGTH = 500;

/**
 * Split text into chunks by paragraphs, respecting max length.
 */
export function chunkText(text: string): string[] {
  const paragraphs = text.split(/\n\n+/).filter((p) => p.trim().length > 0);
  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();

    if (
      current.length + trimmed.length + 2 > MAX_CHUNK_LENGTH &&
      current.length > 0
    ) {
      chunks.push(current.trim());
      current = trimmed;
    } else {
      current += (current ? "\n\n" : "") + trimmed;
    }
  }

  if (current.trim().length > 0) {
    chunks.push(current.trim());
  }

  // If a single chunk is still too long, split by sentences
  const result: string[] = [];
  for (const chunk of chunks) {
    if (chunk.length <= MAX_CHUNK_LENGTH) {
      result.push(chunk);
    } else {
      const sentences = chunk.split(/(?<=[.!?])\s+/);
      let buf = "";
      for (const sentence of sentences) {
        if (
          buf.length + sentence.length + 1 > MAX_CHUNK_LENGTH &&
          buf.length > 0
        ) {
          result.push(buf.trim());
          buf = sentence;
        } else {
          buf += (buf ? " " : "") + sentence;
        }
      }
      if (buf.trim().length > 0) {
        result.push(buf.trim());
      }
    }
  }

  return result;
}

/**
 * Ingest a document: chunk → embed → store in PostgreSQL.
 */
export async function ingestDocument(
  title: string,
  content: string,
  type: "product" | "article" = "article",
  productId?: string,
) {
  const db = getDb();
  const chunks = chunkText(content);

  logger.info({ title, type, chunkCount: chunks.length }, "Ingesting document");

  // Insert document
  const [doc] = await db
    .insert(knowledgeDocuments)
    .values({ title, content, type, productId: productId ?? null })
    .returning();

  // Generate embeddings in batch
  const embeddings = await generateEmbeddings(chunks);

  // Insert chunks with embeddings
  const chunkRows = chunks.map((chunkContent, i) => ({
    documentId: doc.id,
    content: chunkContent,
    embedding: embeddings[i],
    chunkIndex: i,
  }));

  await db.insert(knowledgeChunks).values(chunkRows);

  logger.info(
    { documentId: doc.id, title, chunks: chunks.length },
    "Document ingested successfully",
  );

  return { documentId: doc.id, chunksCreated: chunks.length };
}
