// ─── Stage Definitions & Transition Logic ──────────────────────────────

import type { SessionState, Stage } from "@/types/chat";
import { shouldInjectTestimoni } from "./controller";

export const STAGES: Stage[] = [
  "sapa",
  "pembukaan",
  "konsultasi",
  "testimoni",
  "promo",
  "closing",
  "penutup",
];

/**
 * Deterministic stage transition.
 * Stage is NEVER determined by the model — only by this code.
 */
export function determineNextStage(state: SessionState): Stage {
  const { stage, intentScore, painPoints, turnCount } = state;

  switch (stage) {
    case "sapa":
      return "pembukaan";

    case "pembukaan":
      return "konsultasi";

    case "konsultasi":
      if (intentScore >= 60) return "closing";
      if (intentScore >= 40 && painPoints.length > 0) return "promo";
      if (shouldInjectTestimoni(state)) return "testimoni";
      return "konsultasi";

    case "testimoni":
      if (intentScore >= 60) return "closing";
      if (intentScore >= 40) return "promo";
      return "konsultasi";

    case "promo":
      if (intentScore >= 60) return "closing";
      return "promo";

    case "closing":
      if (intentScore >= 90 || turnCount > 2) return "penutup";
      return "closing";

    case "penutup":
      return "penutup";

    default:
      return stage;
  }
}
