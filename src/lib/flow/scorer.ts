// ─── Intent Scoring (Deterministic, keyword-based) ─────────────────────

import type { SkinProfile } from "@/types/chat";

const INTENT_RULES: { patterns: RegExp[]; delta: number; set?: number }[] = [
  // High intent: wants to buy
  {
    patterns: [
      /\b(mau beli|pengen beli|mau order|checkout|bayar|beli sekarang|pesan|order)\b/i,
    ],
    delta: 0,
    set: 90,
  },
  // Price/purchase inquiry
  {
    patterns: [
      /\b(harga|berapa|price|beli di mana|link beli|ongkir|checkout|keranjang)\b/i,
    ],
    delta: 30,
  },
  // Frustration / tired of trying
  {
    patterns: [
      /\b(capek|cape|frustrasi|udah coba|banyak produk|ga cocok|nggak cocok|gagal|bosan|putus asa)\b/i,
    ],
    delta: 20,
  },
  // Skin type inquiry (moderate intent)
  {
    patterns: [
      /\b(cocok|kulit berminyak|oily|acne prone|sensitif|kering|kombinasi|tipe kulit)\b/i,
    ],
    delta: 15,
  },
  // Concern about product
  {
    patterns: [
      /\b(iritasi|takut|scrub kasar|perih|sakit|bahaya|efek samping)\b/i,
    ],
    delta: 10,
  },
];

export function updateIntentScore(
  message: string,
  currentScore: number,
): number {
  let score = currentScore;
  const lowerMsg = message.toLowerCase();

  for (const rule of INTENT_RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(lowerMsg)) {
        if (rule.set !== undefined) {
          score = rule.set;
        } else {
          score = Math.min(100, score + rule.delta);
        }
        break;
      }
    }
  }

  return score;
}

// ─── Skin Profile Detection ────────────────────────────────────────────

export function detectSkinProfile(
  message: string,
  current: SkinProfile,
): SkinProfile {
  const lower = message.toLowerCase();
  if (/berminyak|oily|minyak/.test(lower)) return "oily";
  if (/sensitif|sensitive/.test(lower)) return "sensitive";
  if (/kombinasi|combo/.test(lower)) return "combo";
  if (/jerawat|acne|bruntusan|komedo/.test(lower) && current === "unknown")
    return "acne";
  return current;
}

// ─── Pain Point Extraction ─────────────────────────────────────────────

const PAIN_POINT_PATTERNS: { pattern: RegExp; label: string }[] = [
  {
    pattern: /jerawat meradang|meradang|inflamasi/i,
    label: "jerawat meradang",
  },
  { pattern: /minyak|berminyak|oily|sebum/i, label: "minyak berlebih" },
  { pattern: /komedo|blackhead|whitehead/i, label: "komedo" },
  { pattern: /merah|kemerahan|redness/i, label: "kemerahan" },
  {
    pattern: /bekas jerawat|dark spot|hiperpigmentasi/i,
    label: "bekas jerawat",
  },
  { pattern: /bruntusan/i, label: "bruntusan" },
  { pattern: /pori|pori-pori|pori besar/i, label: "pori tersumbat" },
];

export function extractPainPoints(
  message: string,
  existing: string[],
): string[] {
  const points = [...existing];
  for (const { pattern, label } of PAIN_POINT_PATTERNS) {
    if (pattern.test(message) && !points.includes(label)) {
      points.push(label);
    }
  }
  return points;
}

// ─── Objection Extraction ──────────────────────────────────────────────

const OBJECTION_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /takut iritasi|iritasi/i, label: "takut iritasi" },
  { pattern: /scrub kasar|takut scrub/i, label: "takut scrub kasar" },
  { pattern: /ga cocok|nggak cocok|tidak cocok/i, label: "takut ga cocok" },
  { pattern: /mahal|kemahalan|harga/i, label: "harga" },
];

export function extractObjections(
  message: string,
  existing: string[],
): string[] {
  const objections = [...existing];
  for (const { pattern, label } of OBJECTION_PATTERNS) {
    if (pattern.test(message) && !objections.includes(label)) {
      objections.push(label);
    }
  }
  return objections;
}
