// ─── Flow Controller: Orchestrates deterministic state updates ─────────

import type { SessionState } from "@/types/chat";
import { PRODUCT } from "@/lib/prompts/knowledge";

/**
 * Check if we should inject a testimonial at this point.
 */
export function shouldInjectTestimoni(state: SessionState): boolean {
  return (
    state.stage === "konsultasi" &&
    state.turnCount >= 3 &&
    state.painPoints.length > 0 &&
    state.intentScore < 60
  );
}

/**
 * Select the best testimonial based on user pain points.
 */
export function selectTestimoni(
  painPoints: string[],
): "amanda" | "silmi" | null {
  const joinedPains = painPoints.join(" ").toLowerCase();

  const amandaMatch = PRODUCT.testimonials.amanda.matchPainPoints.some((kw) =>
    joinedPains.includes(kw),
  );

  const silmiMatch = PRODUCT.testimonials.silmi.matchPainPoints.some((kw) =>
    joinedPains.includes(kw),
  );

  if (amandaMatch && !silmiMatch) return "amanda";
  if (silmiMatch && !amandaMatch) return "silmi";
  if (amandaMatch && silmiMatch) return "amanda";
  return null;
}
