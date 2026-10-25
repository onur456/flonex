import { NextResponse, type NextRequest } from "next/server";
import { syncProfileConnections } from "@/lib/billing";
import {
  deleteShopifyStore,
  listShopifyStores,
  normalizeShopDomain,
} from "@/lib/ecommerce/shopify";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getRequestAuth } from "@/lib/supabaseRequest";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await getRequestAuth(request);

  if (!auth) {
    return NextResponse.json(
      { error: "Sign in to view Shopify stores" },
      { status: 401 }
    );
  }

  try {
    const stores = await listShopifyStores(auth.client, auth.userId);
    return NextResponse.json({ stores });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load stores" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await getRequestAuth(request);

  if (!auth) {
    return NextResponse.json(
      { error: "Sign in to disconnect Shopify" },
      { status: 401 }
    );
  }

  const shop = normalizeShopDomain(request.nextUrl.searchParams.get("shop") || "");
  if (!shop) {
    return NextResponse.json(
      { error: "Enter a domain like your-store.myshopify.com" },
      { status: 400 }
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is missing on the server" },
      { status: 500 }
    );
  }

  try {
    await deleteShopifyStore(admin, auth.userId, shop);
    await syncProfileConnections(admin, auth.userId);
    return NextResponse.json({ success: true, shop });
  } catch (error) {
    console.error("[ecommerce/shopify/stores]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not disconnect the store" },
      { status: 500 }
    );
  }
}
