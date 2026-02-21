import {
  pgTable,
  text,
  timestamp,
  integer,
  index,
  uuid,
  varchar,
  vector,
  jsonb,
  boolean,
  serial,
  bigint,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ─── Products ─────────────────────────────────────────────────────────

export const products = pgTable("products", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  shortName: varchar("short_name", { length: 100 }),
  price: varchar("price", { length: 50 }).notNull(),
  priceNumber: integer("price_number"),
  category: varchar("category", { length: 100 }),
  description: text("description"),
  packaging: varchar("packaging", { length: 100 }),
  bpom: varchar("bpom", { length: 50 }),
  halalMui: varchar("halal_mui", { length: 50 }),
  keyIngredients: jsonb("key_ingredients").$type<string[]>().default([]),
  benefits: jsonb("benefits").$type<string[]>().default([]),
  usage: jsonb("usage").$type<string[]>().default([]),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ─── Knowledge Documents ──────────────────────────────────────────────

export const knowledgeDocuments = pgTable("knowledge_documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  productId: uuid("product_id").references(() => products.id, {
    onDelete: "cascade",
  }),
  title: varchar("title", { length: 255 }).notNull(),
  type: varchar("type", { length: 50 }).notNull().default("article"),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ─── Knowledge Chunks (with vector embeddings) ────────────────────────

export const knowledgeChunks = pgTable(
  "knowledge_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    documentId: uuid("document_id")
      .references(() => knowledgeDocuments.id, { onDelete: "cascade" })
      .notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 1536 }),
    chunkIndex: integer("chunk_index").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("idx_chunks_document_id").on(table.documentId)],
);

// ─── Sessions ─────────────────────────────────────────────────────────

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    stage: varchar("stage", { length: 20 }).notNull().default("sapa"),
    intentScore: integer("intent_score").notNull().default(0),
    skinProfile: varchar("skin_profile", { length: 20 })
      .notNull()
      .default("unknown"),
    painPoints: jsonb("pain_points").$type<string[]>().default([]),
    objections: jsonb("objections").$type<string[]>().default([]),
    summary: text("summary").default(""),
    turnCount: integer("turn_count").notNull().default(0),
    totalTokens: integer("total_tokens").notNull().default(0),
    lastTurnUsage: jsonb("last_turn_usage")
      .$type<{
        inputTokens: number;
        outputTokens: number;
        totalTokens: number;
      }>()
      .default({ inputTokens: 0, outputTokens: 0, totalTokens: 0 }),
    sessionUsageTotal: jsonb("session_usage_total")
      .$type<{
        inputTokens: number;
        outputTokens: number;
        totalTokens: number;
      }>()
      .default({ inputTokens: 0, outputTokens: 0, totalTokens: 0 }),
    errorCount: integer("error_count").notNull().default(0),
    circuitOpen: boolean("circuit_open").notNull().default(false),
    lastErrorAt: bigint("last_error_at", { mode: "number" })
      .notNull()
      .default(0),
    lastRequestId: varchar("last_request_id", { length: 100 }),
    lastResponse: text("last_response"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastActiveAt: timestamp("last_active_at").defaultNow().notNull(),
  },
  (table) => [index("idx_sessions_last_active").on(table.lastActiveAt)],
);

// ─── Messages ─────────────────────────────────────────────────────────

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .references(() => sessions.id, { onDelete: "cascade" })
      .notNull(),
    role: varchar("role", { length: 20 }).notNull(),
    content: text("content").notNull(),
    // Per-message token tracking (only set for assistant messages)
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    // Prompt snapshot (what was sent to the model for this response)
    systemPrompt: text("system_prompt"),
    developerPrompt: text("developer_prompt"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_messages_session_id").on(table.sessionId),
    index("idx_messages_created_at").on(table.createdAt),
  ],
);

// ─── Relations ────────────────────────────────────────────────────────

export const productsRelations = relations(products, ({ many }) => ({
  documents: many(knowledgeDocuments),
}));

export const knowledgeDocumentsRelations = relations(
  knowledgeDocuments,
  ({ one, many }) => ({
    product: one(products, {
      fields: [knowledgeDocuments.productId],
      references: [products.id],
    }),
    chunks: many(knowledgeChunks),
  }),
);

export const knowledgeChunksRelations = relations(
  knowledgeChunks,
  ({ one }) => ({
    document: one(knowledgeDocuments, {
      fields: [knowledgeChunks.documentId],
      references: [knowledgeDocuments.id],
    }),
  }),
);

export const sessionsRelations = relations(sessions, ({ many }) => ({
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  session: one(sessions, {
    fields: [messages.sessionId],
    references: [sessions.id],
  }),
}));
