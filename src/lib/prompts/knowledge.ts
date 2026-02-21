// ─── Product Knowledge (Single Source of Truth) ───────────────────────

export const PRODUCT = {
  name: "ERHA Acneact Acne Cleanser Scrub Beta Plus (ACSBP)",
  shortName: "ERHA Acneact ACSBP",
  price: "Rp110.900",
  priceNumber: 110900,
  packaging: "60 g",
  expiry: "30 Januari 2028",
  bpom: "NA18201202832",
  halalMUI: "00150086800118",
  description:
    "Sabun pembersih wajah krim berbusa dengan scrub lembut, angkat sebum berlebih, kotoran, sel kulit mati. Terbukti klinis mengontrol sebum hingga 8 jam, menjaga kelembapan, tidak menimbulkan iritasi.",
  benefits: [
    "Menghambat bakteri penyebab jerawat (uji in vitro)",
    "Scrub lembut biodegradable",
    "Mengurangi minyak berlebih",
    "Membersihkan hingga ke pori",
    "Mengangkat sel kulit mati",
    "Mencegah bakteri penyebab jerawat",
  ],
  keyIngredients: ["BHA", "Sulphur", "Biodegradable Sphere Scrub"],
  usage: [
    "Basahi wajah",
    "Aplikasikan dan pijat lembut",
    "Bilas hingga bersih",
    "Gunakan 2 sampai 3 kali sehari",
  ],
  shipping: {
    requirement: "Isi alamat lengkap",
    complaint:
      "Komplain wajib disertai video unboxing tanpa putus. Tanpa video unboxing, komplain tidak diproses.",
  },
  testimonials: {
    amanda: {
      name: "Amanda",
      review:
        "Calming, bantu redain jerawat meradang. Cocok banget buat kulit yang lagi meradang dan kemerahan.",
      matchPainPoints: [
        "jerawat meradang",
        "meradang",
        "kemerahan",
        "redness",
        "merah",
        "sakit",
        "inflamasi",
      ],
    },
    silmi: {
      name: "Silmi",
      review:
        "Repurchase sejak 2023, acne prone, scrub kecil tidak sakit, busa tidak berlebihan. Cocok untuk pemakaian jangka panjang.",
      matchPainPoints: [
        "acne prone",
        "jerawat jangka panjang",
        "sering jerawatan",
        "berulang",
        "scrub",
        "cocok",
        "lama",
      ],
    },
  },
} as const;

export function getProductKnowledgeText(): string {
  return `
PRODUCT KNOWLEDGE – SINGLE SOURCE OF TRUTH
============================================
Nama Produk: ${PRODUCT.name}
Harga: ${PRODUCT.price}
Kemasan: ${PRODUCT.packaging}
Expired: ${PRODUCT.expiry}
BPOM: ${PRODUCT.bpom}
Halal MUI: ${PRODUCT.halalMUI}

Deskripsi: ${PRODUCT.description}

Manfaat:
${PRODUCT.benefits.map((b) => `- ${b}`).join("\n")}

Kandungan Utama: ${PRODUCT.keyIngredients.join(", ")}

Cara Pakai:
${PRODUCT.usage.map((u, i) => `${i + 1}. ${u}`).join("\n")}

Ketentuan Pengiriman:
- ${PRODUCT.shipping.requirement}
- ${PRODUCT.shipping.complaint}

Testimoni:
- Amanda: "${PRODUCT.testimonials.amanda.review}"
- Silmi: "${PRODUCT.testimonials.silmi.review}"
`.trim();
}
