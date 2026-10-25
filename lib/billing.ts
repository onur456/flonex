import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CREDIT_COSTS,
  PLAN_LIMITS,
  isPlanTier,
  type CreditAction,
  type PlanTier,
} from "./constants/credits";
import { getRequestAuth, type RequestAuth } from "./supabaseRequest";
import { adminRest, adminWriteError, getSupabaseAdmin } from "./supabaseAdmin";

export interface BillingProfile {
  planTier: PlanTier;
  creditsBalance: number;
  connectedStoreId: string | null;
  connectedSocialAccounts: string[];
  monthlyAbTestsCount: number;
}

export class BillingError extends Error {
  readonly code: "INSUFFICIENT_CREDITS" | "PLAN_FEATURE" | "PLAN_LIMIT" | "UNAUTHENTICATED";
  readonly status: number;

  constructor(
    message: string,
    code: BillingError["code"],
    status: number = code === "UNAUTHENTICATED" ? 401 : code === "INSUFFICIENT_CREDITS" ? 402 : 403
  ) {
    super(message);
    this.name = "BillingError";
    this.code = code;
    this.status = status;
  }
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function billingResponse(error: BillingError): NextResponse {
  return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
}

export function toBillingResponse(error: unknown): NextResponse {
  if (error instanceof BillingError) return billingResponse(error);
  const message = error instanceof Error ? error.message : "Billing error";
  if (message.includes("INSUFFICIENT_CREDITS")) {
    return billingResponse(new BillingError("Not enough credits for this action", "INSUFFICIENT_CREDITS"));
  }
  if (message.includes("PLAN_FEATURE")) {
    return billingResponse(new BillingError("This action is not available on your current plan", "PLAN_FEATURE"));
  }
  if (message.includes("PLAN_LIMIT")) {
    return billingResponse(new BillingError("Your plan limit for this action is used up", "PLAN_LIMIT"));
  }
  return NextResponse.json({ error: message }, { status: 500 });
}

export function readBillingProfile(row: Record<string, unknown> | null | undefined): BillingProfile {
  const planTier = isPlanTier(row?.plan_tier) ? row.plan_tier : "free";
  const creditsBalance =
    typeof row?.credits_balance === "number" ? row.credits_balance : asNumber(row?.credits, 0);
  const social = Array.isArray(row?.connected_social_accounts)
    ? row.connected_social_accounts.filter((item): item is string => typeof item === "string")
    : [];

  return {
    planTier,
    creditsBalance,
    connectedStoreId: typeof row?.connected_store_id === "string" ? row.connected_store_id : null,
    connectedSocialAccounts: social,
    monthlyAbTestsCount: asNumber(row?.monthly_ab_tests_count),
  };
}

const PROFILE_COLUMNS =
  "plan_tier, credits_balance, credits, connected_store_id, connected_social_accounts, monthly_ab_tests_count";

export async function loadBillingProfile(
  client: SupabaseClient,
  userId: string
): Promise<BillingProfile> {
  const { data, error } = await client
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (data) return readBillingProfile(data as Record<string, unknown>);

  const { error: insertError } = await client.from("profiles").upsert(
    {
      id: userId,
      plan_tier: "free",
      credits: PLAN_LIMITS.free.initialCredits,
      credits_balance: PLAN_LIMITS.free.initialCredits,
    },
    { onConflict: "id", ignoreDuplicates: true }
  );
  if (insertError && insertError.code !== "23505") throw new Error(insertError.message);

  const { data: created, error: reloadError } = await client
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();
  if (reloadError) throw new Error(reloadError.message);

  return readBillingProfile(created as Record<string, unknown> | null);
}

function featureBlockedMessage(action: CreditAction, tier: PlanTier): string {
  if (action === "GENERATION_VIDEO") {
    return `Motion Video is not available on the ${tier} plan. Upgrade to Pro or Scale.`;
  }
  if (action === "GENERATION_3D") {
    return `3D models are not available on the ${tier} plan. Upgrade to Pro or Scale.`;
  }
  if (action === "AB_TEST_START") {
    return `A/B tests are not available on the ${tier} plan.`;
  }
  if (action === "SHOPIFY_SYNC") {
    return `Shopify publishing is not available on the ${tier} plan.`;
  }
  if (action === "SOCIAL_PUBLISH") {
    return `Social publishing is not available on the ${tier} plan.`;
  }
  return `This action is not available on the ${tier} plan.`;
}

export async function assertActionAllowed(
  client: SupabaseClient,
  userId: string,
  action: CreditAction
): Promise<BillingProfile> {
  const profile = await loadBillingProfile(client, userId);
  const limits = PLAN_LIMITS[profile.planTier];
  const cost = CREDIT_COSTS[action];

  if (action === "GENERATION_VIDEO" && !limits.allowVideo) {
    throw new BillingError(featureBlockedMessage(action, profile.planTier), "PLAN_FEATURE");
  }
  if (action === "GENERATION_3D" && !limits.allow3D) {
    throw new BillingError(featureBlockedMessage(action, profile.planTier), "PLAN_FEATURE");
  }
  if (action === "AB_TEST_START" && limits.maxAbTestsPerMonth <= 0) {
    throw new BillingError(featureBlockedMessage(action, profile.planTier), "PLAN_FEATURE");
  }
  if ((action === "SHOPIFY_SYNC" || action === "SOCIAL_PUBLISH") && profile.planTier === "free") {
    throw new BillingError(featureBlockedMessage(action, profile.planTier), "PLAN_FEATURE");
  }
  if (profile.creditsBalance < cost) {
    throw new BillingError(
      `Not enough credits: this needs ${cost}, you have ${profile.creditsBalance}`,
      "INSUFFICIENT_CREDITS"
    );
  }
  return profile;
}

export async function consumeAction(client: SupabaseClient, action: CreditAction): Promise<number> {
  const { data, error } = await client.rpc("consume_action", { p_action: action });
  if (error) {
    const message = error.message;
    if (message.includes("INSUFFICIENT_CREDITS")) {
      throw new BillingError(`Not enough credits: this needs ${CREDIT_COSTS[action]}`, "INSUFFICIENT_CREDITS");
    }
    if (message.includes("PLAN_FEATURE")) {
      throw new BillingError("This action is not available on your current plan", "PLAN_FEATURE");
    }
    if (message.includes("PLAN_LIMIT")) {
      throw new BillingError("Your plan limit for this action is used up", "PLAN_LIMIT");
    }
    throw new Error(message);
  }
  return asNumber(data);
}

export async function refundAction(userId: string, action: CreditAction): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    console.error("[billing] cannot refund: no service role", { userId, action });
    return;
  }
  const { error } = await admin.rpc("refund_action", { p_user_id: userId, p_action: action });
  if (error) console.error("[billing] refund_action failed", error.message, { userId, action });
}

export async function requireBillingAuth(request: Request): Promise<RequestAuth> {
  const auth = await getRequestAuth(request);
  if (!auth) {
    throw new BillingError("Sign in to spend credits", "UNAUTHENTICATED");
  }
  return auth;
}

/** Проверка тарифа и баланса, затем работа, списание только после успеха. */
export async function withSettledCharge(
  request: Request,
  action: CreditAction,
  run: (auth: RequestAuth) => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    const auth = await requireBillingAuth(request);
    await assertActionAllowed(auth.client, auth.userId, action);
    const result = await run(auth);
    const body = (await result.json().catch(() => ({}))) as Record<string, unknown>;
    if (!result.ok) {
      return NextResponse.json(body, { status: result.status });
    }
    try {
      const creditsBalance = await consumeAction(auth.client, action);
      return NextResponse.json({ ...body, creditsBalance }, { status: result.status });
    } catch (error) {
      console.error("[billing] consume after success failed", error);
      return NextResponse.json(body, { status: result.status });
    }
  } catch (error) {
    if (error instanceof BillingError) return billingResponse(error);
    return toBillingResponse(error);
  }
}

/** Списание до внешнего вызова, возврат кредитов если операция не удалась. */
export async function withUpfrontCharge<T>(
  auth: RequestAuth,
  action: CreditAction,
  run: () => Promise<T>
): Promise<{ result: T; creditsBalance: number }> {
  await assertActionAllowed(auth.client, auth.userId, action);
  const creditsBalance = await consumeAction(auth.client, action);
  try {
    const result = await run();
    return { result, creditsBalance };
  } catch (error) {
    await refundAction(auth.userId, action);
    throw error;
  }
}

export async function assertStoreSlot(
  client: SupabaseClient,
  userId: string,
  shopDomain: string
): Promise<void> {
  const profile = await loadBillingProfile(client, userId);
  const limits = PLAN_LIMITS[profile.planTier];
  const { data, error } = await client
    .from("shopify_stores")
    .select("shop_domain")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  const domains = (data ?? []).map((row) => String(row.shop_domain));
  if (domains.includes(shopDomain)) return;

  if (domains.length >= limits.maxStores) {
    throw new BillingError(
      limits.maxStores === 0
        ? "The Free plan cannot connect a store. Upgrade to Pro."
        : `You can connect up to ${limits.maxStores} store(s) on the ${profile.planTier} plan.`,
      "PLAN_LIMIT"
    );
  }
}

function decideSocialSlot(
  profile: BillingProfile,
  existingPlatforms: string[],
  incoming: string[]
): string[] {
  const limits = PLAN_LIMITS[profile.planTier];
  const existing = new Set(existingPlatforms);
  const allowed: string[] = [];

  for (const platform of incoming) {
    if (existing.has(platform)) {
      allowed.push(platform);
      continue;
    }
    if (existing.size + allowed.filter((item) => !existing.has(item)).length >= limits.maxSocialAccounts) {
      continue;
    }
    allowed.push(platform);
  }

  if (allowed.length === 0) {
    throw new BillingError(
      limits.maxSocialAccounts === 0
        ? "The Free plan cannot connect social accounts. Upgrade to Pro."
        : `Social-account limit on the ${profile.planTier} plan: ${limits.maxSocialAccounts}.`,
      "PLAN_LIMIT"
    );
  }

  return allowed;
}

async function assertSocialSlotRest(userId: string, incoming: string[]): Promise<string[]> {
  const profileRes = await adminRest<Record<string, unknown>[]>(
    `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=${PROFILE_COLUMNS.replace(/\s+/g, "")}`
  );
  if (!profileRes.ok) throw new Error(adminWriteError(profileRes.data ?? profileRes.text));

  const accountsRes = await adminRest<{ platform?: string }[]>(
    `/rest/v1/social_accounts?user_id=eq.${encodeURIComponent(userId)}&select=platform`
  );
  if (!accountsRes.ok) throw new Error(adminWriteError(accountsRes.data ?? accountsRes.text));

  return decideSocialSlot(
    readBillingProfile(profileRes.data?.[0]),
    (accountsRes.data ?? []).map((row) => String(row.platform ?? "")),
    incoming
  );
}

export async function assertSocialSlot(
  client: SupabaseClient,
  userId: string,
  incoming: string[]
): Promise<string[]> {
  try {
    const profile = await loadBillingProfile(client, userId);
    const { data, error } = await client.from("social_accounts").select("platform").eq("user_id", userId);
    if (error) throw new Error(error.message);
    return decideSocialSlot(
      profile,
      (data ?? []).map((row) => String(row.platform)),
      incoming
    );
  } catch (error) {
    if (error instanceof BillingError) throw error;
    const message = error instanceof Error ? error.message : "";
    if (!/invalid api key/i.test(message)) throw error;
    return assertSocialSlotRest(userId, incoming);
  }
}

export async function syncProfileConnections(admin: SupabaseClient, userId: string): Promise<void> {
  const [stores, accounts] = await Promise.all([
    admin.from("shopify_stores").select("id, shop_domain").eq("user_id", userId).order("created_at", { ascending: true }),
    admin.from("social_accounts").select("platform").eq("user_id", userId),
  ]);

  const storeId =
    stores.data && stores.data.length > 0
      ? String(stores.data[0].shop_domain || stores.data[0].id)
      : null;
  const social = (accounts.data ?? []).map((row) => String(row.platform));

  await admin
    .from("profiles")
    .update({
      connected_store_id: storeId,
      connected_social_accounts: social,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);
}
