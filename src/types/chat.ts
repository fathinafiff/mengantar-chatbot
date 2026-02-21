import { z } from "zod";

// ─── Stages ────────────────────────────────────────────────────────────

export const STAGES = [
  "sapa",
  "pembukaan",
  "konsultasi",
  "testimoni",
  "promo",
  "closing",
  "penutup",
] as const;

export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  sapa: "Sapa",
  pembukaan: "Pembukaan",
  konsultasi: "Konsultasi",
  testimoni: "Testimoni",
  promo: "Promo",
  closing: "Closing",
  penutup: "Penutup",
};

// ─── Skin Profile ──────────────────────────────────────────────────────

export type SkinProfile = "oily" | "acne" | "sensitive" | "combo" | "unknown";

// ─── Token Usage ───────────────────────────────────────────────────────

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

// ─── Session State ─────────────────────────────────────────────────────

export interface SessionState {
  stage: Stage;
  intentScore: number;
  skinProfile: SkinProfile;
  painPoints: string[];
  objections: string[];
  summary: string;
  totalTokens: number;
  errorCount: number;
  // Internal tracking
  messages: ChatMessage[];
  turnCount: number;
  lastTurnUsage: TokenUsage;
  sessionUsageTotal: TokenUsage;
  createdAt: number;
  lastActiveAt: number;
  // Circuit breaker
  lastErrorAt: number;
  circuitOpen: boolean;
  // Idempotency
  lastRequestId: string | null;
  lastResponse: string | null;
}

// ─── Chat Message ──────────────────────────────────────────────────────

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

// ─── API Request ───────────────────────────────────────────────────────

export const chatRequestSchema = z.object({
  sessionId: z.string().min(1),
  message: z.string().min(1).max(800),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

// ─── Stream Metadata ───────────────────────────────────────────────────

export interface StreamMetadata {
  stage: Stage;
  stageIndex: number;
  intentScore: number;
  skinProfile: SkinProfile;
  painPoints: string[];
  objections: string[];
  lastTurnUsage: TokenUsage;
  sessionUsageTotal: TokenUsage;
  turnCount: number;
  modelName: string;
  flowControllerActive: boolean;
  guardrailsActive: boolean;
}
