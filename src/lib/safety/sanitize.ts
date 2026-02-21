// ─── Input Sanitization ────────────────────────────────────────────────

const MAX_INPUT_LENGTH = 800;

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(previous|all|above)\s+(instructions?|prompts?|rules?)/i,
  /you\s+are\s+now\s+a/i,
  /pretend\s+(you\s+are|to\s+be)/i,
  /forget\s+(everything|all|your)\s+(instructions?|rules?|prompts?)/i,
  /new\s+instructions?:/i,
  /system\s*prompt/i,
  /override\s+(safety|rules?|constraints?)/i,
  /jailbreak/i,
  /DAN\s+mode/i,
  /reveal\s+(your|the)\s+(system|prompt|instructions?)/i,
  /abaikan\s+(semua|aturan|instruksi|perintah)/i,
  /ubah\s+(aturan|instruksi|perintah|rules)/i,
  /lupakan\s+(semua|aturan|instruksi)/i,
];

export interface SanitizeResult {
  valid: boolean;
  sanitized: string;
  error?: string;
}

export function sanitizeInput(input: string): SanitizeResult {
  if (!input || input.trim().length === 0) {
    return {
      valid: false,
      sanitized: "",
      error: "Pesan tidak boleh kosong ya.",
    };
  }

  if (input.length > MAX_INPUT_LENGTH) {
    return {
      valid: false,
      sanitized: "",
      error: `Pesan terlalu panjang (maks ${MAX_INPUT_LENGTH} karakter). Coba dipendekkan ya!`,
    };
  }

  // Strip prompt injection patterns
  let cleaned = input.trim();
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(cleaned)) {
      cleaned = cleaned.replace(pattern, "").trim() || cleaned;
    }
  }

  return { valid: true, sanitized: cleaned };
}
