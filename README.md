# ERHA Acneact AI Sales Chatbot

AI-powered sales chatbot for ERHA Acneact skincare. Built with Next.js, OpenAI (Vercel AI SDK), PostgreSQL + pgvector for RAG, and a deterministic 7-stage sales flow.

## Quick Start

```bash
bun install
cp .env.example .env.local   # set OPENAI_API_KEY + DATABASE_URL

docker compose up -d          # PostgreSQL + pgvector
bun run db:push               # push schema
bun run dev                   # start dev server

# Seed product + knowledge
curl -X POST http://localhost:3000/api/knowledge/seed
```

---

## Tech Stack

| Layer         | Technology                                |
| ------------- | ----------------------------------------- |
| Framework     | Next.js 16 (App Router)                   |
| AI Model      | OpenAI gpt-4o-mini via Vercel AI SDK v6   |
| Embeddings    | OpenAI text-embedding-3-small (1536 dims) |
| Database      | PostgreSQL 16 + pgvector                  |
| ORM           | Drizzle ORM                               |
| Session Store | PostgreSQL (sessions + messages tables)   |
| Validation    | Zod                                       |
| Logging       | Pino (structured JSON)                    |
| Icons         | Lucide React                              |
| Styling       | TailwindCSS v4                            |

---

## How It Works

### System Architecture

```
User Message
    │
    ▼
┌──────────────────────────────────────────────────┐
│  1. Zod Validation         (request body)        │
│  2. Input Sanitization     (prompt injection)    │
│  3. Circuit Breaker        (prevent cascade)     │
│  4. Intent Scoring         (keyword-based)       │
│  5. Skin Profile Detection (keyword-based)       │
│  6. Pain Point Extraction  (keyword-based)       │
│  7. Objection Extraction   (keyword-based)       │
│  8. Stage Transition       (deterministic rules) │
│  9. Load Products          (from products table) │
│ 10. RAG Retrieval          (pgvector similarity) │
│ 11. Sliding Window         (last 6 msgs + sum)   │
│ 12. Build Prompt           (products + RAG)      │
│ 13. Call OpenAI            (streaming via AI SDK)│
│ 14. Guardrail Check        (post-process output) │
│ 15. Update Session         (save to PostgreSQL)  │
│ 16. Stream to Client       (SSE with metadata)   │
└──────────────────────────────────────────────────┘
```

### Core Principle: Deterministic Flow Control

The LLM **never** decides what stage the conversation is in. All conversation flow is controlled by code — the model only generates text within the boundaries set by the current stage.

---

## Database Schema

```
┌──────────────┐      ┌───────────────────┐      ┌─────────────────────┐
│  products     │      │ knowledge_documents│      │  knowledge_chunks   │
├──────────────┤      ├───────────────────┤      ├─────────────────────┤
│ id (PK)      │◄────┤│ id (PK)           │◄────┤│ id (PK)             │
│ name          │     ││ product_id (FK?)   │     ││ document_id (FK)    │
│ price         │     ││ title              │     ││ content             │
│ category      │     ││ type               │     ││ embedding (vec1536) │
│ description   │     ││ content            │     ││ chunk_index         │
│ packaging     │     │└───────────────────┘     │└─────────────────────┘
│ bpom          │
│ halal_mui     │      ┌───────────────────┐      ┌─────────────────────┐
│ key_ingredients│     │    sessions        │      │    messages          │
│ benefits      │     ├───────────────────┤      ├─────────────────────┤
│ usage         │     │ id (PK, uuid)     │◄────┤│ id (PK)             │
└──────────────┘      │ stage, intent_score│     ││ session_id (FK)     │
                      │ skin_profile       │     ││ role                │
                      │ pain_points (json) │     ││ content             │
                      │ turn_count, etc.   │     │└─────────────────────┘
                      └───────────────────┘
```

### Two-Layer Knowledge Architecture

The AI receives **two separate knowledge sources** each turn:

| Layer                              | Source Table                 | Contains                                      | Updated By                 |
| ---------------------------------- | ---------------------------- | --------------------------------------------- | -------------------------- |
| **DATA PRODUK** (source of truth)  | `products`                   | Price, BPOM, packaging, ingredients, benefits | Edit product row → instant |
| **KNOWLEDGE BASE** (supplementary) | `knowledge_chunks` (via RAG) | Testimonials, tips, articles                  | Add/edit docs → re-embed   |

**Why?** If you update the price in the `products` table, the AI uses the new price immediately. No need to re-embed knowledge documents.

---

## RAG Knowledge Retrieval

RAG is used for **supplementary knowledge** (testimonials, tips, articles) — NOT for structured product facts:

```
User: "kulitku berminyak dan sering jerawatan"
    │
    ▼
┌─────────────────────┐
│  Embed query         │ → text-embedding-3-small → [0.023, -0.041, ...]
│  (1536 dimensions)   │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  pgvector cosine     │ → SELECT ... ORDER BY embedding <=> query_vector
│  similarity search   │ → Returns top 5 most relevant chunks
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  Inject into prompt  │ → supplements the structured product data
│  as KNOWLEDGE BASE   │
└─────────────────────┘
```

---

## Sliding Window (Token Optimization)

```
Messages ≤ 6:  Send all messages directly
Messages > 6:  Summarize older messages + send recent window
```

| Approach                   | Turn 10 Input Tokens   |
| -------------------------- | ---------------------- |
| **Without** sliding window | ~3,000+ tokens (grows) |
| **With** sliding window    | ~1,200 tokens (flat)   |
| **Combined with RAG**      | **~60% reduction**     |

---

## The 7-Stage Sales Flow

| #   | Stage          | AI Behavior                                         |
| --- | -------------- | --------------------------------------------------- |
| 1   | **Sapa**       | Warm greeting, empathy. No selling.                 |
| 2   | **Pembukaan**  | Respond with empathy. Ask more details.             |
| 3   | **Konsultasi** | Listen, dig pain points. Explain product naturally. |
| 4   | **Testimoni**  | Share relevant testimonial naturally.               |
| 5   | **Promo**      | Encourage gently, reinforce benefits.               |
| 6   | **Closing**    | Recap + soft call-to-action.                        |
| 7   | **Penutup**    | Thank user, leave door open.                        |

### Stage Transitions

```
sapa ──► pembukaan ──► konsultasi ◄──┐
                            │         │
                            ├── intent≥60 ──► closing ──► penutup
                            ├── intent≥40 ──► promo ─────┘
                            └── testimoni ───────────────┘
```

### Developer Prompt (per turn)

```
CONTEXT PERCAKAPAN SAAT INI:
- Stage: Konsultasi (3/7)
- Intent Score: 45/100
- Skin Profile: oily
- Pain Points: jerawat meradang, minyak berlebih
- Turn ke-: 4

INSTRUKSI STAGE "KONSULTASI":
Dengarkan keluhan user, gali pain points...
```

---

## Intent Scoring

Keyword-based, deterministic. Never decided by the AI.

| User Says                         | Score Change    |
| --------------------------------- | --------------- |
| "mau beli", "order", "checkout"   | → Set to **90** |
| "harga", "berapa", "beli di mana" | + **30**        |
| "capek", "frustrasi", "udah coba" | + **20**        |
| "cocok", "kulit berminyak"        | + **15**        |
| "iritasi", "takut scrub"          | + **10**        |

---

## Guardrails

Post-processing on every AI response:

| Rule                | Blocks                                |
| ------------------- | ------------------------------------- |
| No discount claims  | "diskon", "gratis ongkir", "cashback" |
| No medical claims   | "menyembuhkan", "mengobati"           |
| No instant results  | "langsung hilang", "seketika"         |
| No fabricated stats | Percentages not in knowledge          |

---

## API Endpoints

| Method   | Endpoint              | Description                          |
| -------- | --------------------- | ------------------------------------ |
| `POST`   | `/api/chat`           | Chat (streaming + RAG + products)    |
| `GET`    | `/api/products`       | List all products                    |
| `POST`   | `/api/products`       | Create product                       |
| `GET`    | `/api/knowledge`      | List documents (with product links)  |
| `POST`   | `/api/knowledge`      | Create document (auto chunk + embed) |
| `GET`    | `/api/knowledge/:id`  | Get document with chunks             |
| `DELETE` | `/api/knowledge/:id`  | Delete document + chunks             |
| `POST`   | `/api/knowledge/seed` | Seed ERHA product + knowledge        |

---

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── chat/route.ts           ← Chat API (products + RAG + sliding window)
│   │   ├── products/route.ts       ← GET/POST products
│   │   └── knowledge/
│   │       ├── route.ts            ← GET/POST documents
│   │       ├── [id]/route.ts       ← GET/DELETE single document
│   │       └── seed/route.ts       ← Seed product + knowledge
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                    ← Tab switcher (Chat / Knowledge)
├── components/
│   ├── ChatArea.tsx
│   ├── ChatMessage.tsx
│   ├── DebugPanel.tsx
│   ├── Header.tsx                  ← Tab navigation
│   ├── KnowledgePanel.tsx          ← Products + Documents UI
│   ├── QuickReplies.tsx
│   └── TypingIndicator.tsx
├── lib/
│   ├── db/
│   │   ├── index.ts                ← Drizzle client
│   │   └── schema.ts              ← products, documents, chunks, sessions, messages
│   ├── flow/
│   │   ├── controller.ts           ← Testimonial injection
│   │   ├── scorer.ts               ← Intent + profile detection
│   │   └── stages.ts               ← Stage transitions
│   ├── obs/
│   │   └── logger.ts               ← Pino structured logging
│   ├── prompts/
│   │   ├── knowledge.ts            ← Seed data only (not used at runtime)
│   │   ├── system.ts               ← System prompt (products + RAG)
│   │   └── templates.ts            ← Stage-specific instructions
│   ├── rag/
│   │   ├── embeddings.ts           ← OpenAI text-embedding-3-small
│   │   ├── ingest.ts               ← Chunk + embed + store
│   │   └── retriever.ts            ← pgvector similarity search
│   ├── safety/
│   │   ├── guardrails.ts
│   │   └── sanitize.ts
│   └── store/
│       └── session.ts              ← PostgreSQL session persistence
└── types/
    └── chat.ts
```

---

## Environment Variables

| Variable         | Required | Description                        |
| ---------------- | -------- | ---------------------------------- |
| `OPENAI_API_KEY` | ✅       | OpenAI API key (chat + embeddings) |
| `DATABASE_URL`   | ✅       | PostgreSQL URL                     |
| `LOG_LEVEL`      | ❌       | Pino log level (default: `info`)   |

## Scripts

| Script                | Description               |
| --------------------- | ------------------------- |
| `bun run dev`         | Start development server  |
| `bun run build`       | Production build          |
| `bun run db:generate` | Generate migration        |
| `bun run db:migrate`  | Run migrations            |
| `bun run db:push`     | Push schema to PostgreSQL |
| `bun run db:studio`   | Open Drizzle Studio GUI   |

---

## Future Improvements

> Items to implement in the next development cycle:

### 🔴 Redis Caching

- Cache `products` table query (called every turn, data rarely changes)
- Cache session reads (reduce DB round-trips)
- Cache RAG embeddings for frequently asked queries

### 🔴 Rate Limiting

- Re-implement rate limiting with Redis (removed during migration)
- Per-IP and per-session limits to prevent abuse

### 🟡 AI Tool Calling (Function Calling)

- Give the AI **tools** to call product APIs directly:
  - `get_product_list()` — browse available products
  - `get_product_detail(id)` — get full product info
  - `compare_products(id1, id2)` — side-by-side comparison
- Enables multi-product support without sending all products in every prompt
- More natural conversation: AI decides when it needs product info

### 🟡 Multi-Product Support

- Currently optimized for a single product
- Scale the products table and use tool calling or RAG for product selection

### 🟢 Analytics Dashboard

- Token usage tracking per session
- Stage distribution analysis
- Conversion rate (reaching closing/penutup stage)

---

## License

MIT
