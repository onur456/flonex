export type ABVariantKey = "A" | "B";
export type ABTestStatus = "active" | "completed";

export const AB_TEST_DURATIONS = [7, 14, 21, 30] as const;

/** Ниже этого порога разница в CTR — шум, лидера не показываем. */
export const MIN_IMPRESSIONS_PER_VARIANT = 500;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Строка `public.test_rotations` в том объёме, который нужен для подсчёта. */
export interface TestRotationRow {
  variant: ABVariantKey;
  impressions: number;
  clicks: number;
}

/** Строка `public.product_ab_tests` со встроенными ротациями. */
export interface ProductABTestRow {
  id: string;
  shop_domain: string;
  product_id: string;
  product_title: string;
  variant_a_image_url: string;
  variant_a_media_id: string | null;
  variant_b_image_url: string;
  variant_b_media_id: string | null;
  duration_days: number;
  status: ABTestStatus;
  winner: ABVariantKey | null;
  started_at: string;
  ends_at: string;
  applied_at: string | null;
  test_rotations?: TestRotationRow[] | null;
}

export const PRODUCT_AB_TEST_SELECT =
  "id, shop_domain, product_id, product_title, variant_a_image_url, variant_a_media_id, " +
  "variant_b_image_url, variant_b_media_id, duration_days, status, winner, started_at, " +
  "ends_at, applied_at, test_rotations(variant, impressions, clicks)";

export interface ABVariant {
  imageUrl: string;
  impressions: number;
  clicks: number;
  /** CTR в процентах; null, пока вариант ни разу не показывался. */
  ctr: number | null;
}

export interface ABTest {
  id: string;
  shopDomain: string;
  productId: string;
  productTitle: string;
  status: ABTestStatus;
  durationDays: number;
  /** Текущий день теста, начиная с 1; у завершённого равен durationDays. */
  day: number;
  startedAt: string;
  endsAt: string;
  appliedAt: string | null;
  /** Вариант, который сейчас впереди по CTR, если данных достаточно. */
  leader: ABVariantKey | null;
  /** Объявленный победитель: сохранённый в базе или лидер завершённого теста. */
  winner: ABVariantKey | null;
  variantA: ABVariant;
  variantB: ABVariant;
}

export interface StartABTestInput {
  shopDomain: string;
  productId: string;
  /** null — оставить текущую главную картинку товара в Shopify. */
  variantAImageUrl: string | null;
  variantBImageUrl: string;
  durationDays: number;
}

function aggregate(
  imageUrl: string,
  rotations: TestRotationRow[],
  key: ABVariantKey
): ABVariant {
  let impressions = 0;
  let clicks = 0;
  for (const rotation of rotations) {
    if (rotation.variant !== key) continue;
    impressions += rotation.impressions;
    clicks += rotation.clicks;
  }
  return {
    imageUrl,
    impressions,
    clicks,
    ctr: impressions > 0 ? (clicks / impressions) * 100 : null,
  };
}

export function leadingVariant(a: ABVariant, b: ABVariant): ABVariantKey | null {
  if (Math.min(a.impressions, b.impressions) < MIN_IMPRESSIONS_PER_VARIANT) return null;
  if (a.ctr === null || b.ctr === null || a.ctr === b.ctr) return null;
  return b.ctr > a.ctr ? "B" : "A";
}

export function toABTest(row: ProductABTestRow, now = Date.now()): ABTest {
  const rotations = row.test_rotations ?? [];
  const variantA = aggregate(row.variant_a_image_url, rotations, "A");
  const variantB = aggregate(row.variant_b_image_url, rotations, "B");
  const leader = leadingVariant(variantA, variantB);

  const startedMs = new Date(row.started_at).getTime();
  const status: ABTestStatus =
    row.status === "completed" || now >= new Date(row.ends_at).getTime()
      ? "completed"
      : "active";
  const day =
    status === "completed"
      ? row.duration_days
      : Math.min(row.duration_days, Math.floor((now - startedMs) / DAY_MS) + 1);

  return {
    id: row.id,
    shopDomain: row.shop_domain,
    productId: row.product_id,
    productTitle: row.product_title,
    status,
    durationDays: row.duration_days,
    day,
    startedAt: row.started_at,
    endsAt: row.ends_at,
    appliedAt: row.applied_at,
    leader,
    winner: row.winner ?? (status === "completed" ? leader : null),
    variantA,
    variantB,
  };
}

export function testEndsAt(startedAt: Date, durationDays: number): Date {
  return new Date(startedAt.getTime() + durationDays * DAY_MS);
}

export function isAllowedDuration(value: number): boolean {
  return (AB_TEST_DURATIONS as readonly number[]).includes(value);
}

export function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

/** Ссылка на товар в админке Shopify по GID вида gid://shopify/Product/123. */
export function shopifyProductAdminUrl(shopDomain: string, productId: string): string {
  const numericId = productId.split("/").pop() ?? productId;
  return `https://${shopDomain}/admin/products/${numericId}`;
}
