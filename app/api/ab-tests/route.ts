import { NextResponse, type NextRequest } from "next/server";
import {
  PRODUCT_AB_TEST_SELECT,
  isAllowedDuration,
  isHttpUrl,
  testEndsAt,
  toABTest,
  type ProductABTestRow,
} from "@/lib/abTests";
import { toBillingResponse, withUpfrontCharge } from "@/lib/billing";
import {
  getShopifyCredentials,
  getShopifyProductImage,
  normalizeShopDomain,
} from "@/lib/ecommerce/shopify";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getRequestAuth } from "@/lib/supabaseRequest";

export const runtime = "nodejs";

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function GET(request: NextRequest) {
  const auth = await getRequestAuth(request);
  if (!auth) {
    return NextResponse.json({ error: "Войдите в аккаунт, чтобы видеть A/B тесты" }, { status: 401 });
  }

  const { data, error } = await auth.client
    .from("product_ab_tests")
    .select(PRODUCT_AB_TEST_SELECT)
    .order("created_at", { ascending: false })
    .overrideTypes<ProductABTestRow[], { merge: false }>();

  if (error) {
    console.error("[ab-tests] list", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ tests: (data ?? []).map((row) => toABTest(row)) });
}

export async function POST(request: NextRequest) {
  const auth = await getRequestAuth(request);
  if (!auth) {
    return NextResponse.json({ error: "Войдите в аккаунт, чтобы запускать A/B тесты" }, { status: 401 });
  }

  const body = asRecord(await request.json().catch(() => ({})));
  const shopDomain = normalizeShopDomain(asString(body.shopDomain));
  const productId = asString(body.productId);
  const variantAImageUrl = asString(body.variantAImageUrl) || null;
  const variantBImageUrl = asString(body.variantBImageUrl);
  const durationDays = Number(body.durationDays);

  if (!shopDomain || !productId.startsWith("gid://shopify/Product/")) {
    return NextResponse.json({ error: "Выберите товар из подключённого магазина" }, { status: 400 });
  }
  if (!isHttpUrl(variantBImageUrl) || (variantAImageUrl && !isHttpUrl(variantAImageUrl))) {
    return NextResponse.json({ error: "Нужны ссылки на картинки обоих вариантов" }, { status: 400 });
  }
  if (!isAllowedDuration(durationDays)) {
    return NextResponse.json({ error: "Недопустимая длительность теста" }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: "На сервере нет SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 });
  }

  try {
    const credentials = await getShopifyCredentials(admin, auth.userId, shopDomain);
    if (!credentials) {
      return NextResponse.json({ error: "Этот магазин не подключён" }, { status: 404 });
    }

    const product = await getShopifyProductImage(
      credentials.shopDomain,
      credentials.accessToken,
      productId
    );
    if (!product) {
      return NextResponse.json({ error: "Товар не найден в Shopify" }, { status: 404 });
    }

    const variantA = variantAImageUrl
      ? { url: variantAImageUrl, mediaId: null }
      : { url: product.imageUrl, mediaId: product.mediaId };

    if (!variantA.url) {
      return NextResponse.json(
        { error: "У товара нет главной картинки — выберите вариант A из генераций" },
        { status: 400 }
      );
    }
    if (variantA.url === variantBImageUrl) {
      return NextResponse.json({ error: "Варианты A и B должны отличаться" }, { status: 400 });
    }

    const startedAt = new Date();
    const { result, creditsBalance } = await withUpfrontCharge(auth, "AB_TEST_START", async () => {
      const { data, error } = await admin
        .from("product_ab_tests")
        .insert({
          user_id: auth.userId,
          shop_domain: credentials.shopDomain,
          product_id: product.productId,
          product_title: product.title,
          variant_a_image_url: variantA.url,
          variant_a_media_id: variantA.mediaId,
          variant_b_image_url: variantBImageUrl,
          duration_days: durationDays,
          started_at: startedAt.toISOString(),
          ends_at: testEndsAt(startedAt, durationDays).toISOString(),
        })
        .select(PRODUCT_AB_TEST_SELECT)
        .single()
        .overrideTypes<ProductABTestRow, { merge: false }>();

      if (error?.code === "23505") {
        throw new Error("AB_TEST_EXISTS");
      }
      if (error || !data) {
        throw new Error(error?.message || "Не удалось сохранить тест");
      }
      return data;
    });

    return NextResponse.json({ test: toABTest(result), creditsBalance }, { status: 201 });
  } catch (error) {
    console.error("[ab-tests] create", error);
    if (error instanceof Error && error.message === "AB_TEST_EXISTS") {
      return NextResponse.json({ error: "По этому товару уже идёт тест" }, { status: 409 });
    }
    return toBillingResponse(error);
  }
}
