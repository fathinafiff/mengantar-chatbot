// ─── Output Guardrails ─────────────────────────────────────────────────

const VIOLATION_PATTERNS: { pattern: RegExp; type: string; message: string }[] =
  [
    {
      pattern:
        /\b(diskon|discount|promo|gratis ongkir|free ongkir|cashback|voucher|kupon|potongan harga)\b/i,
      type: "discount_claim",
      message: "Klaim diskon/promo yang tidak ada di knowledge",
    },
    {
      pattern:
        /\b(menyembuhkan|mengobati|obat|cure|dijamin hilang|pasti sembuh|100% efektif|dijamin ampuh)\b/i,
      type: "medical_claim",
      message: "Klaim medis yang tidak diperbolehkan",
    },
    {
      pattern:
        /\b(langsung hilang|seketika|instant result|dalam 1 hari|1 minggu hilang|3 hari bersih)\b/i,
      type: "instant_result",
      message: "Janji hasil instan",
    },
    {
      pattern: /\b(\d{2,3})\s*%/,
      type: "fabricated_stat",
      message: "Angka persentase yang mungkin tidak ada di knowledge",
    },
  ];

export interface ViolationResult {
  safe: boolean;
  violations: { type: string; message: string; match: string }[];
}

export function checkViolations(response: string): ViolationResult {
  const violations: { type: string; message: string; match: string }[] = [];

  for (const { pattern, type, message } of VIOLATION_PATTERNS) {
    const match = response.match(pattern);
    if (match) {
      violations.push({ type, message, match: match[0] });
    }
  }

  return { safe: violations.length === 0, violations };
}

// ─── Fallback Messages ─────────────────────────────────────────────────

export const FALLBACK_MESSAGES = {
  modelError:
    "Maaf ya, tadi ada kendala sebentar dari sistem kami. 😔 Kamu bisa ulang pertanyaanmu tadi? Aku masih di sini kok!",
  circuitOpen:
    "Wah maaf ya, sistem kami sedang ada gangguan sementara. Coba lagi dalam beberapa saat ya. Kalau butuh bantuan segera, kamu bisa hubungi CS ERHA langsung. 🙏",
  rateLimited:
    "Kamu cukup aktif ya! 😊 Untuk kenyamanan bersama, coba tunggu sebentar sebelum kirim pesan lagi ya.",
  turnLimitReached:
    "Kita sudah cukup banyak ngobrol di sesi ini ya! 😄 Kalau masih ada pertanyaan, kamu bisa mulai sesi baru. Terima kasih sudah mengobrol!",
  violationFallback:
    "Aku bantu jelaskan tentang produk ERHA Acneact ya. Produk ini adalah sabun pembersih wajah dengan scrub lembut biodegradable yang terbukti klinis mengontrol sebum hingga 8 jam dan tidak menimbulkan iritasi. Ada yang mau kamu tanyakan lagi? 😊",
} as const;

export function getCorrectionPrompt(violations: string[]): string {
  return `
PERINGATAN: Respons sebelumnya mengandung pelanggaran: ${violations.join(", ")}.
Tolong buat ulang respons tanpa:
- Klaim diskon atau promo
- Klaim medis
- Janji hasil instan
- Angka yang tidak ada di product knowledge
Tetap jawab dengan empati dan berdasarkan product knowledge yang ada.
`.trim();
}
