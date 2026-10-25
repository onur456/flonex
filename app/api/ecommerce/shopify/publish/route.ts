import { NextResponse, type NextRequest } from "next/server";
import { toBillingResponse, withUpfrontCharge } from "@/lib/billing";
import {
  getShopifyCredentials,
  isShopifyConfigured,
  normalizeShopDomain,
  publishToShopify,
} from "@/lib/ecommerce/shopify";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getRequestAuth } from "@/lib/supabaseRequest";

export const runtime = "nodejs";
export const maxDuration = 60;

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: NextRequest) {
  const auth = await getRequestAuth(request);

  if (!auth) {
    return NextResponse.json(
      { error: "Sign in to publish to Shopify" },
      { status: 401 }
    );
  }

  if (!isShopifyConfigured) {
    return NextResponse.json(
      { error: "Shopify is not configured: SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET are required" },
      { status: 500 }
    );
  }

  const body = asRecord(await request.json().catch(() => ({})));
  const shopDomain = normalizeShopDomain(asString(body.shopDomain) || asString(body.shop));
  const title = asString(body.title);
  const description = asString(body.description);
  const price = asString(body.price);
  const model3dUrl = asString(body.model3dUrl) || null;
  const imageUrls = Array.isArray(body.imageUrls)
    ? body.imageUrls.filter((item): item is string => typeof item === "string" && item.startsWith("http"))
    : [];

  if (!shopDomain) {
    return NextResponse.json({ error: "Enter a connected shop domain" }, { status: 400 });
  }

  if (!title) {
    return NextResponse.json({ error: "Product title is required" }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is missing on the server" },
      { status: 500 }
    );
  }

  try {
    const { result, creditsBalance } = await withUpfrontCharge(auth, "SHOPIFY_SYNC", async () => {
      const credentials = await getShopifyCredentials(admin, auth.userId, shopDomain);
      if (!credentials) {
        throw new Error("This store is not connected. Click Connect Shopify.");
      }

      return publishToShopify({
        shopDomain: credentials.shopDomain,
        accessToken: credentials.accessToken,
        title,
        description,
        price,
        imageUrls,
        model3dUrl,
      });
    });

    return NextResponse.json({ success: true, product: result, creditsBalance });
  } catch (error) {
    console.error("[ecommerce/shopify/publish]", error);
    if (error instanceof Error && error.message.includes("not connected")) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return toBillingResponse(error);
  }
}
