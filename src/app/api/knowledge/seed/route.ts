import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { products } from "@/lib/db/schema";
import { ingestDocument } from "@/lib/rag/ingest";
import { PRODUCT } from "@/lib/prompts/knowledge";

/**
 * POST /api/knowledge/seed — Seed the database with ERHA product + supplementary docs.
 *
 * Structured product data (price, BPOM, ingredients, etc.) lives in the `products` table.
 * Knowledge documents only contain supplementary info (benefits explanation, testimonials, tips).
 */
export async function POST() {
  try {
    const db = getDb();

    // 1. Create the product row (structured data — source of truth)
    const [product] = await db
      .insert(products)
      .values({
        name: PRODUCT.name,
        shortName: PRODUCT.shortName,
        price: PRODUCT.price,
        priceNumber: PRODUCT.priceNumber,
        category: "Facial Cleanser / Scrub",
        description: PRODUCT.description,
        packaging: PRODUCT.packaging,
        bpom: PRODUCT.bpom,
        halalMui: PRODUCT.halalMUI,
        keyIngredients: [...PRODUCT.keyIngredients],
        benefits: [...PRODUCT.benefits],
        usage: [...PRODUCT.usage],
      })
      .returning();

    // 2. Ingest supplementary knowledge documents (NOT pricing/BPOM — that's in products table)
    const results = [];

    // Benefits deep dive & usage tips
    const benefitsDoc = `
Penjelasan Detail Manfaat ERHA Acneact ACSBP:

• Menghambat bakteri penyebab jerawat — mengandung Sulphur yang terbukti secara uji in vitro menghambat pertumbuhan bakteri P. acnes di kulit.
• Scrub lembut biodegradable — partikel scrub kecil dan halus, tidak menyakitkan, aman untuk kulit sensitif, dan ramah lingkungan.
• Mengurangi minyak berlebih — BHA (Beta Hydroxy Acid) membantu mengontrol produksi sebum. Terbukti klinis kontrolsebum hingga 8 jam.
• Membersihkan hingga ke pori — formulasi krim berbusa yang efektif mengangkat kotoran, sisa makeup, dan polusi dari dalam pori.
• Mengangkat sel kulit mati — scrub lembut membantu eksfoliasi, menjaga tekstur kulit tetap halus dan cerah.
• Menjaga kelembapan — tidak membuat kulit kering setelah pemakaian, cocok untuk pemakaian rutin 2–3x sehari.

Tips Maksimal:
- Gunakan rutin pagi dan malam untuk hasil optimal
- Pijat lembut selama 30–60 detik, jangan terlalu keras
- Jika kulit sedang iritasi berat, kurangi frekuensi menjadi 1x sehari
- Bisa dikombinasikan dengan pelembap ringan setelah pemakaian

Ketentuan Pengiriman:
- ${PRODUCT.shipping.requirement}
- ${PRODUCT.shipping.complaint}
    `.trim();

    results.push(
      await ingestDocument(
        "Manfaat & Tips Pemakaian ERHA Acneact ACSBP",
        benefitsDoc,
        "product",
        product.id,
      ),
    );

    // Testimonials
    const testimonialsDoc = `
Testimoni Pengguna ERHA Acneact ACSBP:

Amanda — Kulit berjerawat meradang dan kemerahan:
"${PRODUCT.testimonials.amanda.review}"
Cocok untuk masalah: ${PRODUCT.testimonials.amanda.matchPainPoints.join(", ")}

Silmi — Kulit acne prone, pemakaian jangka panjang:
"${PRODUCT.testimonials.silmi.review}"
Cocok untuk masalah: ${PRODUCT.testimonials.silmi.matchPainPoints.join(", ")}
    `.trim();

    results.push(
      await ingestDocument(
        "Testimoni Pengguna ERHA Acneact ACSBP",
        testimonialsDoc,
        "product",
        product.id,
      ),
    );

    return NextResponse.json({
      message: "Product and knowledge seeded successfully",
      productId: product.id,
      documentsCreated: results.length,
      results,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to seed knowledge";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
