# ERHA Acneact AI Sales Chatbot

AI-powered sales chatbot for ERHA Acneact ACSBP skincare product. Built with Next.js, OpenAI (via Vercel AI SDK), and a deterministic 7-stage sales flow.

## Quick Start

```bash
# Install
bun install

# Configure
cp .env.example .env.local
# Edit .env.local — set OPENAI_API_KEY (required)

# Run
bun run dev
```

## Tech Stack

| Layer         | Technology                                  |
| ------------- | ------------------------------------------- |
| Framework     | Next.js 16 (App Router)                     |
| AI            | OpenAI gpt-4o-mini via Vercel AI SDK v6     |
| Validation    | Zod                                         |
| Logging       | Pino (structured JSON)                      |
| Session Store | Upstash Redis (with in-memory fallback)     |
| Rate Limiting | Upstash Ratelimit (with in-memory fallback) |
| Icons         | Lucide React                                |
| Styling       | TailwindCSS v4                              |

---

## How It Works

### The Core Principle: Deterministic Flow Control

The LLM **never** decides what stage the conversation is in. All conversation flow is controlled by code — the model only generates text within the boundaries set by the current stage.

```
User Message
    │
    ▼
┌─────────────────────────┐
│  1. Zod Validation      │  ← Validates request body
│  2. Input Sanitization  │  ← Blocks prompt injection
│  3. Rate Limit Check    │  ← Per-IP + per-session
│  4. Circuit Breaker     │  ← Prevents cascading errors
│  5. Intent Scoring      │  ← Keyword-based, deterministic
│  6. Skin Profile Detect │  ← Keyword-based
│  7. Pain Point Extract  │  ← Keyword-based
│  8. Objection Extract   │  ← Keyword-based
│  9. Stage Transition    │  ← Deterministic rules (see below)
│ 10. Build Prompt        │  ← Injects stage-specific instructions
│ 11. Call OpenAI         │  ← Streaming via Vercel AI SDK
│ 12. Guardrail Check     │  ← Post-process for violations
│ 13. Update Session      │  ← Save to Redis / memory
│ 14. Stream to Client    │  ← SSE with metadata
└─────────────────────────┘
```

---

## The 7-Stage Sales Flow

Each stage tells the AI **how** to behave. The stage is injected into the prompt as a "developer instruction" — the AI receives different instructions depending on which stage the system has determined.

### Stage Definitions

| #   | Stage          | Purpose      | AI Behavior                                                                                                                |
| --- | -------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Sapa**       | Greeting     | Warm greeting, show empathy about acne problems, ask about skin condition. No selling.                                     |
| 2   | **Pembukaan**  | Opening      | Respond with empathy to what user shared. Ask more details. Don't mention product yet.                                     |
| 3   | **Konsultasi** | Consultation | Listen to complaints, dig into pain points. Explain product relevance naturally. Ask follow-up questions. No hard selling. |
| 4   | **Testimoni**  | Testimonial  | Share a relevant testimonial naturally: "ada juga nih yang punya pengalaman mirip kamu..." Ask for user's opinion after.   |
| 5   | **Promo**      | Promotion    | User understands the product but is still hesitant. Gently encourage, reinforce benefits. **Never claim discounts.**       |
| 6   | **Closing**    | Soft Close   | Recap user's condition and why the product fits. Offer gentle call-to-action with choices. **Never pressure.**             |
| 7   | **Penutup**    | Wrap Up      | Thank user, remind proper usage, leave door open for future questions. Keep it short.                                      |

### How Stages Affect the Conversation

Every time the user sends a message, the system:

1. **Scores intent** from the message (keyword-based, `lib/flow/scorer.ts`)
2. **Determines the next stage** based on current state (code rules, `lib/flow/stages.ts`)
3. **Injects stage-specific instructions** into the prompt (`lib/prompts/templates.ts`)

The AI model receives these instructions as part of its system context and generates a response accordingly. **The AI cannot skip stages or change its own stage.**

### Stage Transition Rules

```
sapa ──────────► pembukaan (always advances after first reply)
                    │
                    ▼
              konsultasi ◄──────────────────────────────┐
                    │                                    │
                    ├── intentScore >= 60 ──────► closing │
                    ├── intentScore >= 40 ──────► promo   │
                    │   + painPoints > 0                  │
                    ├── shouldInjectTestimoni ──► testimoni│
                    │   (turn >= 3, painPoints > 0,       │
                    │    intentScore < 60)                 │
                    └── else: stay in konsultasi          │
                                                          │
              testimoni ──┤                               │
                    ├── intentScore >= 60 ──────► closing  │
                    ├── intentScore >= 40 ──────► promo    │
                    └── else ──────────────────────────────┘

              promo
                    ├── intentScore >= 60 ──────► closing
                    └── else: stay in promo

              closing
                    ├── intentScore >= 90 ──────► penutup
                    ├── turnCount > 2 ─────────► penutup
                    └── else: stay in closing

              penutup ─── (terminal, stays here)
```

---

## Intent Scoring

Intent score (0–100) measures how close the user is to buying. It's **keyword-based and deterministic** — never decided by the AI.

| User Says                                      | Score Change    |
| ---------------------------------------------- | --------------- |
| "mau beli", "order", "checkout", "bayar"       | → Set to **90** |
| "harga", "berapa", "beli di mana", "link beli" | + **30**        |
| "capek", "frustrasi", "udah coba", "ga cocok"  | + **20**        |
| "cocok", "kulit berminyak", "acne prone"       | + **15**        |
| "iritasi", "takut scrub", "efek samping"       | + **10**        |

**Source:** `src/lib/flow/scorer.ts` → `updateIntentScore()`

---

## Skin Profile Detection

Detected from keywords in user messages. Once set, persists for the session.

| Keywords                         | Profile     |
| -------------------------------- | ----------- |
| berminyak, oily, minyak          | `oily`      |
| sensitif, sensitive              | `sensitive` |
| kombinasi, combo                 | `combo`     |
| jerawat, acne, bruntusan, komedo | `acne`      |

**Source:** `src/lib/flow/scorer.ts` → `detectSkinProfile()`

---

## Pain Points & Objections

Extracted from user messages and accumulated throughout the session.

**Pain Points:** jerawat meradang, minyak berlebih, komedo, kemerahan, bekas jerawat, bruntusan, pori tersumbat

**Objections:** takut iritasi, takut scrub kasar, takut ga cocok, harga

These are displayed in the debug panel and influence testimonial selection.

---

## Guardrails

Post-processing checks on every AI response. If violated, the response is regenerated.

| Rule                | What It Blocks                                                |
| ------------------- | ------------------------------------------------------------- |
| No discount claims  | "diskon", "gratis ongkir", "cashback", "voucher"              |
| No medical claims   | "menyembuhkan", "mengobati", "dijamin hilang", "100% efektif" |
| No instant results  | "langsung hilang", "seketika", "dalam 1 hari"                 |
| No fabricated stats | Any percentage like "85% users..." not in product knowledge   |

If a violation is detected:

1. The AI is asked to regenerate with a correction prompt
2. If the retry still violates, a safe **fallback message** is used instead

**Source:** `src/lib/safety/guardrails.ts`

---

## Reliability Engineering

| Feature                | Description                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Circuit Breaker**    | After 2 consecutive errors within 2 min, the circuit opens for 1 min. During this time, a friendly fallback message is returned without calling OpenAI. |
| **Retry Logic**        | If OpenAI fails, the system retries once. Double failure triggers the circuit breaker.                                                                  |
| **Rate Limiting**      | 30 requests per 5 minutes per IP (sliding window). 20 turns max per session.                                                                            |
| **Input Sanitization** | Max 800 chars. Blocks prompt injection patterns (e.g., "ignore previous instructions").                                                                 |
| **Zod Validation**     | Request body must match `{ sessionId: string, message: string }`.                                                                                       |
| **Timeout**            | 10-second abort signal on OpenAI calls.                                                                                                                 |

---

## Session State

Stored in Upstash Redis (or in-memory if no credentials). 30-minute TTL.

```typescript
interface SessionState {
  stage: Stage; // Current conversation stage
  intentScore: number; // 0-100 purchase intent
  skinProfile: SkinProfile; // oily | acne | sensitive | combo | unknown
  painPoints: string[]; // Accumulated pain points
  objections: string[]; // Accumulated objections
  messages: ChatMessage[]; // Full conversation history
  turnCount: number; // Number of user messages
  lastTurnUsage: TokenUsage; // Tokens used this turn
  sessionUsageTotal: TokenUsage; // Total tokens used
  circuitOpen: boolean; // Circuit breaker state
  errorCount: number; // Consecutive error count
}
```

---

## Project Structure

```
src/
├── app/
│   ├── api/chat/route.ts       ← API endpoint (POST /api/chat)
│   ├── globals.css             ← Design system
│   ├── layout.tsx              ← Root layout
│   └── page.tsx                ← Main UI orchestrator
├── components/
│   ├── ChatArea.tsx            ← Chat interface
│   ├── ChatMessage.tsx         ← Individual message bubble
│   ├── DebugPanel.tsx          ← Real-time diagnostics sidebar
│   ├── Header.tsx              ← App header
│   ├── QuickReplies.tsx        ← Quick reply buttons
│   └── TypingIndicator.tsx     ← Typing animation
├── lib/
│   ├── flow/
│   │   ├── controller.ts       ← Testimonial injection logic
│   │   ├── scorer.ts           ← Intent scoring + profile detection
│   │   └── stages.ts           ← Stage transition rules
│   ├── obs/
│   │   ├── logger.ts           ← Pino structured logging
│   │   └── ratelimit.ts        ← Rate limiting
│   ├── prompts/
│   │   ├── knowledge.ts        ← Product data (single source of truth)
│   │   ├── system.ts           ← AI persona + constraints
│   │   └── templates.ts        ← Stage-specific instructions
│   ├── safety/
│   │   ├── guardrails.ts       ← Output violation detection
│   │   └── sanitize.ts         ← Input sanitization
│   └── store/
│       └── session.ts          ← Session persistence (Redis/memory)
└── types/
    └── chat.ts                 ← TypeScript types + Zod schemas
```

---

## Environment Variables

| Variable                   | Required | Description                                 |
| -------------------------- | -------- | ------------------------------------------- |
| `OPENAI_API_KEY`           | ✅       | OpenAI API key                              |
| `UPSTASH_REDIS_REST_URL`   | ❌       | Upstash Redis URL (falls back to in-memory) |
| `UPSTASH_REDIS_REST_TOKEN` | ❌       | Upstash Redis token                         |
| `LOG_LEVEL`                | ❌       | Pino log level (default: `info`)            |

## License

MIT
