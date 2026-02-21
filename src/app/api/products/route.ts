import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { products } from "@/lib/db/schema";
import { desc } from "drizzle-orm";
import { z } from "zod/v4";

const createProductSchema = z.object({
  name: z.string().min(1).max(255),
  shortName: z.string().max(100).optional(),
  price: z.string().min(1).max(50),
  priceNumber: z.number().int().optional(),
  category: z.string().max(100).optional(),
  description: z.string().optional(),
  packaging: z.string().max(100).optional(),
  bpom: z.string().max(50).optional(),
  halalMui: z.string().max(50).optional(),
  keyIngredients: z.array(z.string()).optional(),
  benefits: z.array(z.string()).optional(),
  usage: z.array(z.string()).optional(),
});

/**
 * GET /api/products — List all products
 */
export async function GET() {
  try {
    const db = getDb();

    const allProducts = await db
      .select()
      .from(products)
      .orderBy(desc(products.createdAt));

    return NextResponse.json({ products: allProducts });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch products";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/products — Create a new product
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createProductSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const db = getDb();

    const [product] = await db.insert(products).values(parsed.data).returning();

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create product";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
