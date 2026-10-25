import { NextResponse, type NextRequest } from "next/server";
import { PRODUCT_AB_TEST_SELECT, toABTest, type ProductABTestRow } from "@/lib/abTests";
import { getShopifyCredentials, setShopifyFeaturedImage } from "@/lib/ecommerce/shopify";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getRequestAuth } from "@/lib/supabaseRequest";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getRequestAuth(request);
  if (!auth) {
    return NextResponse.json({ error: "Sign in to apply the winner" }, { status: 401 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is missing on the server" }, { status: 500 });
  }

  const { id } = await params;

  try {
    const { data: row, error } = await admin
      .from("product_ab_tests")
      .select(PRODUCT_AB_TEST_SELECT)
      .eq("id", id)
      .eq("user_id", auth.userId)
      .maybeSingle()
      .overrideTypes<ProductABTestRow, { merge: false }>();

    if (error) throw new Error(error.message);
    if (!row) {
      return NextResponse.json({ error: "Test not found" }, { status: 404 });
    }

    const test = toABTest(row);
    const winner = test.winner ?? test.leader;
    if (!winner) {
      return NextResponse.json(
        { error: "Not enough data yet to pick a winner" },
        { status: 409 }
      );
    }

    const credentials = await getShopifyCredentials(admin, auth.userId, row.shop_domain);
    if (!credentials) {
      return NextResponse.json({ error: "The store for this test is no longer connected" }, { status: 404 });
    }

    const { mediaId } = await setShopifyFeaturedImage({
      shopDomain: credentials.shopDomain,
      accessToken: credentials.accessToken,
      productId: row.product_id,
      imageUrl: winner === "A" ? row.variant_a_image_url : row.variant_b_image_url,
      mediaId: winner === "A" ? row.variant_a_media_id : row.variant_b_media_id,
      alt: row.product_title,
    });

    const { data: updated, error: updateError } = await admin
      .from("product_ab_tests")
      .update({
        status: "completed",
        winner,
        applied_at: new Date().toISOString(),
        [winner === "A" ? "variant_a_media_id" : "variant_b_media_id"]: mediaId,
      })
      .eq("id", row.id)
      .select(PRODUCT_AB_TEST_SELECT)
      .single()
      .overrideTypes<ProductABTestRow, { merge: false }>();

    if (updateError || !updated) {
      throw new Error(updateError?.message || "The image was updated, but the test was not saved");
    }

    return NextResponse.json({ test: toABTest(updated) });
  } catch (error) {
    console.error("[ab-tests] apply", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not apply the winner" },
      { status: 500 }
    );
  }
}
