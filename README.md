# ERHA Acneact AI Sales Chatbot

An AI-powered sales chatbot that guides skincare conversations through a 7-stage sales flow. The AI generates natural, empathetic responses — but all conversation state (stage transitions, intent scoring, skin profiling) is controlled deterministically by code. The AI never decides what stage it's in.

Built with Next.js 16, OpenAI gpt-4o-mini, PostgreSQL + pgvector, and Drizzle ORM.

---

## Quick Start

```bash
# 1. Install dependencies
bun install

# 2. Set environment variables
cp .env.example .env.local
# Edit .env.local — set OPENAI_API_KEY and DATABASE_URL

# 3. Start PostgreSQL with pgvector
docker compose up -d

# 4. Push database schema
bun run db:push

# 5. Start the dev server
bun run dev

# 6. Seed ERHA product data + knowledge documents
curl -X POST http://localhost:3000/api/knowledge/seed
```

---

## Tech Stack

| Layer      | Technology                           | Version   |
| ---------- | ------------------------------------ | --------- |
| Framework  | Next.js (App Router)                 | 16.1.6    |
| AI         | OpenAI gpt-4o-mini via Vercel AI SDK | ai 6.x    |
| Embeddings | OpenAI text-embedding-3-small        | 1536 dims |
| Database   | PostgreSQL + pgvector                | 16        |
| ORM        | Drizzle ORM                          | 0.45.x    |
| Validation | Zod                                  | 4.x       |
| Logging    | Pino (structured JSON)               | 10.x      |
| Icons      | Lucide React                         | 0.575.x   |
| Styling    | TailwindCSS                          | 4.x       |
| Runtime    | Bun                                  | —         |

---

## How the Chat API Works

Every time a user sends a message, `POST /api/chat` runs this pipeline:

```
User message arrives
    │
    ▼
1. Zod validation           → reject invalid request (400)
2. Input sanitization        → max 800 chars, block prompt injection
3. Load session from DB      → get or create session in PostgreSQL
4. Circuit breaker check     → if 2+ consecutive errors, return fallback
5. Save user message to DB   → INSERT into messages table
6. Intent scoring            → regex keywords → update intent_score (0–100)
7. Skin profile detection    → regex → set oily/acne/sensitive/combo/unknown
8. Pain point extraction     → regex → append to pain_points[]
9. Objection extraction      → regex → append to objections[]
10. Stage transition         → deterministic rules based on scores/counts
11. Load all products        → SELECT * FROM products (source of truth)
12. RAG retrieval            → embed query → cosine search → top 5 chunks
13. Sliding window           → if >6 messages, summarize old + keep recent
14. Build system prompt      → inject products data + RAG context
15. Build developer prompt   → inject stage, scores, profile, instructions
16. Call OpenAI (streaming)  → gpt-4o-mini, 280 max tokens, temp 0.4
17. Guardrail check          → scan output for violations → regenerate if bad
18. Save assistant message   → INSERT into messages table
19. Update session state     → persist stage, scores, usage to DB
20. Stream to client         → SSE with content chunks + metadata
```

### Key Design Decision: The AI Never Controls State

All of these are determined by **code, not the AI**:

- Which **stage** the conversation is in (determined by `determineNextStage()` in `stages.ts`)
- The **intent score** (determined by regex keyword matching in `scorer.ts`)
- The **skin profile** (detected by regex in `scorer.ts`)
- **Pain points and objections** (extracted by regex in `scorer.ts`)
- Whether to **inject a testimonial** (decided by `shouldInjectTestimoni()` in `controller.ts`)

The AI only receives these values as context and generates text accordingly. It cannot modify them.

---

## Database Schema

The application uses 5 PostgreSQL tables:

### `products` — Structured Product Data (Source of Truth)

Stores the factual, frequently-updated product information: price, BPOM number, ingredients, packaging, etc. Queried on **every chat turn** and injected directly into the system prompt.

| Column            | Type         | Description                   |
| ----------------- | ------------ | ----------------------------- |
| `id`              | uuid PK      | Auto-generated                |
| `name`            | varchar(255) | Full product name             |
| `short_name`      | varchar(100) | Short name for display        |
| `price`           | varchar(50)  | Price text (e.g. "Rp110.900") |
| `price_number`    | integer      | Numeric price for comparisons |
| `category`        | varchar(100) | Product category              |
| `description`     | text         | Product description           |
| `packaging`       | varchar(100) | Net weight / packaging info   |
| `bpom`            | varchar(50)  | BPOM registration number      |
| `halal_mui`       | varchar(50)  | Halal MUI certificate number  |
| `key_ingredients` | jsonb        | Array of key ingredient names |
| `benefits`        | jsonb        | Array of product benefits     |
| `usage`           | jsonb        | Array of usage steps          |

### `knowledge_documents` — RAG Source Documents

Stores supplementary knowledge: testimonials, tips, articles. Each document is linked to a product (optional) and automatically chunked + embedded.

| Column       | Type                          |
| ------------ | ----------------------------- |
| `id`         | uuid PK                       |
| `product_id` | uuid FK → products (nullable) |
| `title`      | varchar(255)                  |
| `type`       | "product" or "article"        |
| `content`    | text (original full content)  |

### `knowledge_chunks` — Vector Embeddings for RAG

Each document is split into chunks (~500 chars) and each chunk is embedded using OpenAI `text-embedding-3-small`. Used for cosine similarity search via pgvector.

| Column        | Type                          |
| ------------- | ----------------------------- |
| `id`          | uuid PK                       |
| `document_id` | uuid FK → knowledge_documents |
| `content`     | text (chunk text)             |
| `embedding`   | vector(1536)                  |
| `chunk_index` | integer                       |

### `sessions` — Chat Sessions

Stores all conversation state. Replaces the previous Redis/in-memory session store.

| Column                | Type    | Description                                |
| --------------------- | ------- | ------------------------------------------ |
| `id`                  | uuid PK | Client-generated session UUID              |
| `stage`               | varchar | Current sales stage (sapa→penutup)         |
| `intent_score`        | integer | 0–100, how ready to buy                    |
| `skin_profile`        | varchar | oily, acne, sensitive, combo, unknown      |
| `pain_points`         | jsonb   | Array of detected pain points              |
| `objections`          | jsonb   | Array of detected objections               |
| `summary`             | text    | Sliding window summary of older messages   |
| `turn_count`          | integer | Number of user-assistant exchanges         |
| `total_tokens`        | integer | Cumulative token usage                     |
| `last_turn_usage`     | jsonb   | { inputTokens, outputTokens, totalTokens } |
| `session_usage_total` | jsonb   | Cumulative token usage breakdown           |
| `error_count`         | integer | Circuit breaker error counter              |
| `circuit_open`        | boolean | Whether circuit breaker is tripped         |

### `messages` — Individual Chat Messages

Each message is stored as a separate row, not as a JSON blob in the session. Ordered by `created_at`.

| Column       | Type                  |
| ------------ | --------------------- |
| `id`         | uuid PK               |
| `session_id` | uuid FK → sessions    |
| `role`       | "user" or "assistant" |
| `content`    | text                  |
| `created_at` | timestamp             |

---

## Two-Layer Knowledge Architecture

The AI receives **two separate knowledge sources** in every prompt:

### Layer 1: DATA PRODUK (from `products` table)

Injected as structured text. This is the **single source of truth** for facts like price, BPOM, ingredients, packaging. If you update the price in the products table, the AI immediately uses the new price — no re-embedding needed.

```
DATA PRODUK (SUMBER KEBENARAN):
============================================
PRODUK: ERHA Acneact Acne Cleanser Scrub Beta Plus (ACSBP)
Harga: Rp110.900
Kemasan: 60 g
BPOM: NA18201202832
Kandungan Utama: BHA, Sulphur, Biodegradable Sphere Scrub
Manfaat:
- Menghambat bakteri penyebab jerawat
- Scrub lembut biodegradable
...
```

### Layer 2: KNOWLEDGE BASE TAMBAHAN (from RAG / pgvector)

Retrieved via cosine similarity search. Contains supplementary knowledge that doesn't need real-time updates: testimonials, usage tips, detailed benefit explanations, articles.

```
KNOWLEDGE BASE TAMBAHAN (artikel, testimoni, tips):
============================================
Amanda — Kulit berjerawat meradang:
"Calming, bantu redain jerawat meradang..."

Tips: Gunakan rutin pagi dan malam...
```

### Why Two Layers?

| Problem                               | Solution                                         |
| ------------------------------------- | ------------------------------------------------ |
| Price changes frequently              | → comes from `products` table, instant update    |
| Testimonials don't change             | → embedded in vectorDB, retrieved via RAG        |
| BPOM/regulatory info must be accurate | → structured in `products`, not buried in chunks |
| New articles added over time          | → add via Knowledge Base UI, auto-embedded       |

---

## RAG Pipeline

Used for supplementary knowledge retrieval (testimonials, tips, articles):

1. **Chunking** — `ingest.ts` splits text into ~500 char chunks by paragraph boundaries, with sentence-level fallback
2. **Embedding** — `embeddings.ts` calls OpenAI `text-embedding-3-small` to generate 1536-dim vectors, batched
3. **Storage** — chunks + embeddings stored in `knowledge_chunks` table with pgvector
4. **Retrieval** — `retriever.ts` embeds the user's query, runs cosine similarity (`<=>`) against all chunks, returns top 5

```sql
SELECT content, 1 - (embedding <=> $queryVector) as similarity
FROM knowledge_chunks
ORDER BY embedding <=> $queryVector
LIMIT 5
```

---

## Sliding Window (Token Optimization)

To prevent token costs from growing with conversation length, messages are windowed.

**When messages ≤ 6**: all messages are sent directly to the model — no summarization happens.

**When messages > 6**: the sliding window kicks in:

1. **Split** — older messages (everything before the last 6) are separated from the recent 6
2. **Summarize** — each older message is truncated to 100 chars and joined: `"User: kulitku berminyak... | AI: Wah, pasti frustasi ya..."`
3. **Truncate** — the summary string is capped at 300 characters total
4. **Save** — the summary is persisted to `sessions.summary` in the database
5. **Inject** — the summary is sent as the first message: `[Konteks sebelumnya: ...]`, followed by the 6 most recent messages

```
                          Messages ≤ 6
system + developer + [msg1, msg2, msg3, msg4, msg5, msg6]

                          Messages > 6
system + developer + [summary of msg1..N] + [msg(N+1), ..., msg(N+6)]
```

> **Note:** The summary is a simple text truncation, NOT an LLM-generated summary. This means zero extra API cost, but the trade-off is lower context quality for very long conversations. This is a potential area for improvement — using an LLM to summarize would retain more meaning but costs an extra API call per turn.

---

## The 7-Stage Sales Flow

Stages are defined in `stages.ts`. Each stage has specific AI behavior instructions defined in `templates.ts`.

| #   | Stage          | What the AI Does                                              | Moves to Next When                                                                           |
| --- | -------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | **Sapa**       | Warm greeting, show empathy. No selling.                      | Always → pembukaan                                                                           |
| 2   | **Pembukaan**  | Empathize with user's story. Ask details. No product mention. | Always → konsultasi                                                                          |
| 3   | **Konsultasi** | Listen, dig pain points. Explain product naturally.           | intent ≥ 60 → closing, intent ≥ 40 + pain points → promo, turn ≥ 3 + pain points → testimoni |
| 4   | **Testimoni**  | Share relevant testimonial. Ask opinion.                      | intent ≥ 60 → closing, intent ≥ 40 → promo, else → konsultasi                                |
| 5   | **Promo**      | Reinforce benefits. Suggest buying. No fake discounts.        | intent ≥ 60 → closing                                                                        |
| 6   | **Closing**    | Recap + soft CTA with choices. Don't pressure.                | intent ≥ 90 or turn > 2 → penutup                                                            |
| 7   | **Penutup**    | Thank user, remind usage, leave door open.                    | Terminal                                                                                     |

### Testimonial Selection

When the system decides to inject a testimonial (`controller.ts`), it picks the most relevant one based on keyword matching between the user's pain points and predefined testimonial tags:

- **Amanda**: jerawat meradang, kemerahan, redness, inflamasi
- **Silmi**: acne prone, sering jerawatan, berulang, pemakaian lama

---

## Intent Scoring

Fully deterministic, regex-based. Defined in `scorer.ts`. The AI has zero control over this.

| User Keywords                                                      | Effect        |
| ------------------------------------------------------------------ | ------------- |
| "mau beli", "order", "checkout", "bayar", "beli sekarang", "pesan" | **Set to 90** |
| "harga", "berapa", "price", "beli di mana", "link beli", "ongkir"  | **+30**       |
| "capek", "frustrasi", "udah coba", "ga cocok", "putus asa"         | **+20**       |
| "cocok", "kulit berminyak", "oily", "acne prone", "sensitif"       | **+15**       |
| "iritasi", "takut", "scrub kasar", "perih", "efek samping"         | **+10**       |

Score is capped at 100.

---

## Guardrails

Every AI response is scanned by `guardrails.ts` before being sent to the user. If a violation is detected, the model is asked to regenerate. If it fails twice, a safe fallback response is used.

| Rule                       | Blocked Patterns                                            |
| -------------------------- | ----------------------------------------------------------- |
| No discount/promo claims   | diskon, gratis ongkir, cashback, voucher, kupon             |
| No medical claims          | menyembuhkan, mengobati, obat, dijamin hilang, pasti sembuh |
| No instant result promises | langsung hilang, seketika, dalam 1 hari, 3 hari bersih      |
| No fabricated statistics   | Any XX% pattern not in product knowledge                    |

---

## Circuit Breaker

If OpenAI returns errors 2 times consecutively within a 2-minute window, the circuit opens and all requests receive a friendly fallback message for 1 minute. After cooldown, the circuit resets automatically.

---

## Knowledge Base UI

The app has two tabs:

### Live Chat Tab

- Chat interface with streaming responses
- Quick reply buttons for common questions
- Debug panel showing stage, intent score, skin profile, token usage

### Knowledge Base Tab

Two sections:

**📦 Products** — add/view products with structured fields. Each product card expands to show linked knowledge documents.

**📄 Articles & Knowledge** — add standalone articles or documents linked to a specific product. Each document is automatically chunked and embedded when added.

---

## API Endpoints

| Method   | Endpoint              | Description                                    |
| -------- | --------------------- | ---------------------------------------------- |
| `POST`   | `/api/chat`           | Send a chat message (streaming SSE response)   |
| `GET`    | `/api/products`       | List all products                              |
| `POST`   | `/api/products`       | Create a new product                           |
| `GET`    | `/api/knowledge`      | List all knowledge documents with chunk counts |
| `POST`   | `/api/knowledge`      | Create document (auto-chunked and embedded)    |
| `GET`    | `/api/knowledge/:id`  | Get single document with its chunks            |
| `DELETE` | `/api/knowledge/:id`  | Delete document and all its chunks             |
| `POST`   | `/api/knowledge/seed` | Seed ERHA product + supplementary documents    |

---

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── chat/route.ts            ← Main chat endpoint (streaming SSE)
│   │   ├── products/route.ts        ← Products CRUD API
│   │   └── knowledge/
│   │       ├── route.ts             ← Documents list + create
│   │       ├── [id]/route.ts        ← Single document get + delete
│   │       └── seed/route.ts        ← Seed initial product + knowledge
│   ├── globals.css                  ← All styles (design tokens, components)
│   ├── layout.tsx                   ← Root layout with Inter font
│   └── page.tsx                     ← Tab switcher (Live Chat / Knowledge Base)
│
├── components/
│   ├── Header.tsx                   ← App header with tab navigation
│   ├── ChatArea.tsx                 ← Chat messages + input + history
│   ├── ChatMessage.tsx              ← Single message bubble (user/ai)
│   ├── TypingIndicator.tsx          ← Animated typing dots
│   ├── QuickReplies.tsx             ← Quick reply suggestion buttons
│   ├── DebugPanel.tsx               ← Stage/score/token debug sidebar
│   └── KnowledgePanel.tsx           ← Products + documents management UI
│
├── lib/
│   ├── db/
│   │   ├── index.ts                 ← Drizzle client initialization
│   │   └── schema.ts               ← All 5 tables + relations
│   │
│   ├── flow/
│   │   ├── stages.ts                ← Stage transition rules (deterministic)
│   │   ├── scorer.ts                ← Intent, skin profile, pain points, objections
│   │   └── controller.ts            ← Testimonial injection logic
│   │
│   ├── prompts/
│   │   ├── system.ts                ← System prompt builder (products + RAG)
│   │   ├── templates.ts             ← Stage-specific AI instructions
│   │   └── knowledge.ts             ← Seed data only (not used at runtime)
│   │
│   ├── rag/
│   │   ├── embeddings.ts            ← OpenAI text-embedding-3-small wrapper
│   │   ├── ingest.ts                ← Chunk text + embed + store in DB
│   │   └── retriever.ts             ← Cosine similarity search via pgvector
│   │
│   ├── safety/
│   │   ├── sanitize.ts              ← Input sanitization (length, injection)
│   │   └── guardrails.ts            ← Output violation scanning + fallbacks
│   │
│   ├── store/
│   │   └── session.ts               ← Session CRUD (PostgreSQL-backed)
│   │
│   └── obs/
│       └── logger.ts                ← Pino structured JSON logger
│
└── types/
    └── chat.ts                      ← TypeScript types + Zod schemas
```

---

## Environment Variables

| Variable         | Required | Description                                                                                          |
| ---------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| `OPENAI_API_KEY` | ✅ Yes   | OpenAI API key for chat (gpt-4o-mini) and embeddings (text-embedding-3-small)                        |
| `DATABASE_URL`   | ✅ Yes   | PostgreSQL connection string. Default: `postgresql://postgres:postgres@localhost:5432/sales_chatbot` |
| `LOG_LEVEL`      | ❌ No    | Pino log level. Options: trace, debug, info, warn, error. Default: `info`                            |

## Scripts

| Script                | Description                                      |
| --------------------- | ------------------------------------------------ |
| `bun run dev`         | Start Next.js development server with hot reload |
| `bun run build`       | Create optimized production build                |
| `bun run start`       | Start production server                          |
| `bun run lint`        | Run ESLint                                       |
| `bun run db:generate` | Generate Drizzle migration files                 |
| `bun run db:migrate`  | Run pending migrations                           |
| `bun run db:push`     | Push schema directly to database (dev)           |
| `bun run db:studio`   | Open Drizzle Studio database GUI                 |

---

## Contributing / Future Improvements

This project is open to contributions. Here are the planned improvements:

### 🔴 Priority: Redis Caching Layer

The `products` table is queried on **every chat turn** — same data, rarely changes. Adding Redis would cache:

- Product list (invalidate on product update)
- Session reads (reduce DB round-trips per turn)
- Embedding results for common queries

### 🔴 Priority: Rate Limiting

Rate limiting was removed during the Redis → PostgreSQL migration. Needs to be re-implemented:

- Per-IP request throttling
- Per-session turn limits (currently hardcoded at 20 in guardrails)
- Could use Redis or a simple PostgreSQL counter

### 🟡 Feature: AI Tool Calling (Function Calling)

Instead of injecting all products in every prompt, give the AI tools:

- `get_product_list()` — browse available products
- `get_product_detail(productId)` — fetch full product info
- `compare_products(id1, id2)` — side-by-side comparison

This would make multi-product support more scalable and reduce prompt size.

### 🟡 Feature: Multi-Product Support

Currently the system is optimized for a single product. Scaling to many products would benefit from:

- Tool calling (so the AI queries only relevant products)
- Product similarity search (vector-based product matching)
- Product categories and filtering

### 🟢 Feature: Analytics Dashboard

- Token usage tracking per session and aggregate
- Stage distribution (how many conversations reach closing?)
- Conversion funnel analysis
- Average conversation length

### 🟢 Feature: Admin UI for Products

- Edit product details (price, BPOM, etc.) from the Knowledge Base tab
- Product CRUD with inline editing
- Bulk import/export

---

## License

MIT
