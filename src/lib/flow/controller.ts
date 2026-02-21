// ─── Flow Controller: Orchestrates deterministic state updates ─────────

import type { SessionState } from "@/types/chat";

/**
 * Testimonial matching keywords (decoupled from knowledge.ts).
 * knowledge.ts is only used for initial seeding into the database.
 */
const TESTIMONIAL_KEYWORDS = {
  amanda: [
    "jerawat meradang",
    "meradang",
    "kemerahan",
    "redness",
    "merah",
    "sakit",
    "inflamasi",
  ],
  silmi: [
    "acne prone",
    "jerawat jangka panjang",
    "sering jerawatan",
    "berulang",
    "scrub",
    "cocok",
    "lama",
  ],
};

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

  const amandaMatch = TESTIMONIAL_KEYWORDS.amanda.some((kw) =>
    joinedPains.includes(kw),
  );

  const silmiMatch = TESTIMONIAL_KEYWORDS.silmi.some((kw) =>
    joinedPains.includes(kw),
  );

  if (amandaMatch && !silmiMatch) return "amanda";
  if (silmiMatch && !amandaMatch) return "silmi";
  if (amandaMatch && silmiMatch) return "amanda";
  return null;
}
