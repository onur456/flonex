import { NextResponse, type NextRequest } from "next/server";
import {
  exchangeShopifyCode,
  isShopifyConfigured,
  normalizeShopDomain,
  saveShopifyStore,
  verifyShopifyHmac,
} from "@/lib/ecommerce/shopify";
import { appOrigin } from "@/lib/meta";
import { assertStoreSlot, syncProfileConnections } from "@/lib/billing";
import { verifyOAuthState } from "@/lib/oauthState";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function backToApp(request: NextRequest, params: Record<string, string>): NextResponse {
  const target = new URL("/", appOrigin(request.url));
  target.searchParams.set("view", "stores");

  for (const [key, value] of Object.entries(params)) {
    target.searchParams.set(key, value);
  }

  return NextResponse.redirect(target);
}

function failure(request: NextRequest, message: string): NextResponse {
  return backToApp(request, { shopify: "error", message });
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  const oauthError = params.get("error_description") || params.get("error");
  if (oauthError) {
    return failure(request, oauthError);
  }

  if (!isShopifyConfigured) {
    return failure(
      request,
      "Shopify is not configured: SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET are required"
    );
  }

  if (!verifyShopifyHmac(params)) {
    return failure(request, "Shopify HMAC did not match — request rejected");
  }

  const userId = verifyOAuthState(params.get("state"));
  if (!userId) {
    return failure(
      request,
      "The connect link expired or is invalid — click Connect again"
    );
  }

  const shop = normalizeShopDomain(params.get("shop") || "");
  const code = params.get("code");
  if (!shop || !code) {
    return failure(request, "Shopify did not return a shop or code");
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return failure(request, "SUPABASE_SERVICE_ROLE_KEY is missing on the server");
  }

  try {
    const accessToken = await exchangeShopifyCode(shop, code);
    await assertStoreSlot(admin, userId, shop);
    await saveShopifyStore(admin, userId, shop, accessToken);
    await syncProfileConnections(admin, userId);

    return backToApp(request, {
      shopify: "connected",
      shop,
    });
  } catch (error) {
    console.error("[ecommerce/shopify/callback]", error);
    return failure(
      request,
      error instanceof Error ? error.message : "Could not connect Shopify"
    );
  }
}
