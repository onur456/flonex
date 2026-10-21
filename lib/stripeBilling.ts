import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PLAN_PRICES, isPaidPlan, isPlanTier, type PaidPlanTier, type PlanTier } from "@/lib/credits";
import { getStripe } from "@/lib/stripe";
import { adminRest, adminWriteError, getSupabaseAdmin, supabaseAdminIssue } from "@/lib/supabaseAdmin";

export function parseCredits(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return null;
  return parsed;
}

export function asCustomerId(value: unknown): string | null {
  if (typeof value === "string" && value) return value;
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id: unknown }).id;
    return typeof id === "string" ? id : null;
  }
  return null;
}

export function asSubscriptionId(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value === "object" && "id" in value) {
    const id = (value as { id: unknown }).id;
    return typeof id === "string" ? id : null;
  }
  return null;
}

function looksLikeUserId(value: string | null | undefined): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim()
  );
}

export function planTierFromMetadata(metadata: Stripe.Metadata | null | undefined): PaidPlanTier {
  return isPaidPlan(metadata?.planTier) ? metadata.planTier : "pro";
}

function sessionEmail(session: Stripe.Checkout.Session): string | null {
  const email = session.customer_details?.email || session.customer_email;
  return email?.trim().toLowerCase() || null;
}

async function findUserIdByEmail(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const target = email.trim().toLowerCase();
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) {
      console.error("[stripe-billing] auth.admin.listUsers failed:", error.message);
      return null;
    }
    const match = data.users.find((user) => user.email?.trim().toLowerCase() === target);
    if (match?.id) return match.id;
    if (!data.users.length || data.users.length < 200) break;
  }
  return null;
}

async function findUserIdByCustomer(customerId: string | null): Promise<string | null> {
  if (!customerId) return null;
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();

  if (error) {
    console.warn("[stripe-billing] stripe_customer_id lookup skipped:", error.message);
    return null;
  }
  return typeof data?.id === "string" ? data.id : null;
}

export async function resolveUserId(options: {
  userId?: string | null;
  clientReferenceId?: string | null;
  customerId?: string | null;
  email?: string | null;
}): Promise<string | null> {
  const directId = options.userId?.trim() || options.clientReferenceId?.trim() || null;
  if (looksLikeUserId(directId)) return directId;

  const byCustomer = await findUserIdByCustomer(options.customerId ?? null);
  if (byCustomer) return byCustomer;

  if (options.email) {
    const byEmail = await findUserIdByEmail(options.email);
    if (byEmail) return byEmail;
  }

  return directId;
}

export async function readProfileBilling(
  userId: string,
  client?: SupabaseClient | null
): Promise<{
  planTier: PlanTier;
  creditsBalance: number;
} | null> {
  const supabase = client ?? getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("plan_tier, credits_balance, credits")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) {
    if (error) console.error("[stripe-billing] profile read failed:", error.message);
    return null;
  }

  const creditsBalance =
    typeof data.credits_balance === "number"
      ? data.credits_balance
      : typeof data.credits === "number"
        ? data.credits
        : 0;

  return {
    planTier: isPlanTier(data.plan_tier) ? data.plan_tier : "free",
    creditsBalance,
  };
}

async function restUpsertProfile(patch: Record<string, unknown>) {
  const result = await adminRest("/rest/v1/profiles?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify(patch),
  });
  if (result.ok) return;
  throw new Error(adminWriteError(result.data ?? result.text));
}

async function upsertProfilePlan(options: {
  userId: string;
  planTier: PaidPlanTier;
  credits: number;
  customerId: string | null;
  subscriptionId: string | null;
}) {
  const { userId, planTier, credits, customerId, subscriptionId } = options;
  const now = new Date().toISOString();
  const fullPatch: Record<string, unknown> = {
    id: userId,
    plan_tier: planTier,
    credits,
    credits_balance: credits,
    updated_at: now,
  };
  if (customerId) fullPatch.stripe_customer_id = customerId;
  if (subscriptionId) {
    fullPatch.stripe_subscription_id = subscriptionId;
    fullPatch.stripe_subscription_status = "active";
  }

  try {
    await restUpsertProfile(fullPatch);
    return;
  } catch (error) {
    console.warn("[stripe-billing] full profile REST upsert failed:", adminWriteError(error));
  }

  await restUpsertProfile({
    id: userId,
    plan_tier: planTier,
    credits,
    credits_balance: credits,
    updated_at: now,
  });
}

export async function applyPaidPlan(options: {
  userId: string;
  planTier: PaidPlanTier;
  ledgerId: string;
  customerId: string | null;
  subscriptionId: string | null;
}) {
  const { userId, planTier, ledgerId, customerId, subscriptionId } = options;
  const credits = PLAN_PRICES[planTier].monthlyCredits;
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    throw new Error(supabaseAdminIssue() || "SUPABASE_SERVICE_ROLE_KEY is missing");
  }

  const { data, error } = await supabase.rpc("apply_paid_plan", {
    p_user_id: userId,
    p_plan: planTier,
    p_credits: credits,
    p_ledger_id: ledgerId,
    p_customer_id: customerId,
    p_subscription_id: subscriptionId,
  });

  if (!error) {
    console.log("[stripe-billing] Plan applied via RPC", {
      userId,
      planTier,
      credits,
      ledgerId,
      nextCredits: data,
    });
    return;
  }

  console.warn("[stripe-billing] apply_paid_plan RPC unavailable, using fallback:", error.message);

  const { error: ledgerError } = await supabase.from("credit_purchases").insert({
    user_id: userId,
    stripe_session_id: ledgerId,
    credits,
  });

  if (ledgerError && ledgerError.code !== "23505") {
    console.warn("[stripe-billing] credit_purchases insert skipped:", ledgerError.message);
  }

  await upsertProfilePlan({
    userId,
    planTier,
    credits,
    customerId,
    subscriptionId,
  });

  console.log("[stripe-billing] Plan applied via fallback", {
    userId,
    planTier,
    credits,
    ledgerId,
  });
}

export async function applyPaidPlanAsUser(
  client: SupabaseClient,
  options: {
    userId: string;
    planTier: PaidPlanTier;
    ledgerId: string;
    customerId: string | null;
    subscriptionId: string | null;
  }
) {
  const credits = PLAN_PRICES[options.planTier].monthlyCredits;
  const { error: rpcError } = await client.rpc("confirm_own_paid_plan", {
    p_plan: options.planTier,
    p_credits: credits,
    p_ledger_id: options.ledgerId,
    p_customer_id: options.customerId ?? "",
    p_subscription_id: options.subscriptionId ?? "",
  });
  if (!rpcError) return;

  console.warn("[stripe-billing] confirm_own_paid_plan unavailable:", rpcError.message);
  const now = new Date().toISOString();
  const corePatch = {
    plan_tier: options.planTier,
    credits,
    credits_balance: credits,
    updated_at: now,
  };
  const fullPatch: Record<string, unknown> = { ...corePatch };
  if (options.customerId) fullPatch.stripe_customer_id = options.customerId;
  if (options.subscriptionId) {
    fullPatch.stripe_subscription_id = options.subscriptionId;
    fullPatch.stripe_subscription_status = "active";
  }

  const tryUpdate = async (patch: Record<string, unknown>) => {
    const { data, error } = await client
      .from("profiles")
      .update(patch)
      .eq("id", options.userId)
      .select("plan_tier, credits_balance");
    if (error) return { error, updated: false };
    return { error: null, updated: Boolean(data?.length) };
  };

  let result = await tryUpdate(fullPatch);
  if (result.updated) return;
  result = await tryUpdate(corePatch);
  if (result.updated) return;

  throw new Error(
    (result.error ? adminWriteError(result.error) + " " : "") +
      "Выполните supabase/plan_checkout.sql в Supabase → SQL Editor, затем повторите оплату."
  );
}

export async function addCreditsToProfile(
  userId: string,
  creditsToAdd: number,
  stripeSessionId: string
) {
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    throw new Error(supabaseAdminIssue() || "SUPABASE_SERVICE_ROLE_KEY is missing");
  }

  const { data, error } = await supabase.rpc("add_profile_credits", {
    p_user_id: userId,
    p_credits: creditsToAdd,
    p_stripe_session_id: stripeSessionId,
  });

  if (!error) {
    console.log("[stripe-billing] Credits added via RPC", {
      userId,
      creditsToAdd,
      nextCredits: data,
      stripeSessionId,
    });
    return;
  }

  console.warn("[stripe-billing] add_profile_credits RPC unavailable, using fallback:", error.message);

  const { error: ledgerError } = await supabase.from("credit_purchases").insert({
    user_id: userId,
    stripe_session_id: stripeSessionId,
    credits: creditsToAdd,
  });

  if (ledgerError && ledgerError.code !== "23505") {
    console.warn("[stripe-billing] credit_purchases insert skipped:", ledgerError.message);
  }

  const alreadyApplied = ledgerError?.code === "23505";
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("credits_balance, credits")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    throw new Error(adminWriteError(profileError));
  }

  const currentCredits =
    typeof profile?.credits_balance === "number"
      ? profile.credits_balance
      : typeof profile?.credits === "number"
        ? profile.credits
        : 0;

  const nextCredits = alreadyApplied ? currentCredits : currentCredits + creditsToAdd;

  const { error: upsertError } = await supabase.from("profiles").upsert(
    {
      id: userId,
      credits: nextCredits,
      credits_balance: nextCredits,
    },
    { onConflict: "id" }
  );

  if (upsertError) throw new Error(adminWriteError(upsertError));
}

async function cancelPreviousSubscription(currentId: string | null, userId: string) {
  if (!currentId) return;
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  const { data } = await supabase
    .from("profiles")
    .select("stripe_subscription_id")
    .eq("id", userId)
    .maybeSingle();

  const previous = typeof data?.stripe_subscription_id === "string" ? data.stripe_subscription_id : null;
  if (!previous || previous === currentId) return;

  try {
    await getStripe().subscriptions.cancel(previous);
  } catch (error) {
    console.warn("[stripe-billing] could not cancel previous subscription", previous, error);
  }
}

export function isPlanCheckoutSession(session: Stripe.Checkout.Session): boolean {
  return session.metadata?.kind === "plan" || session.mode === "subscription";
}

export async function fulfillCheckoutSession(
  session: Stripe.Checkout.Session,
  expectedUserId?: string
): Promise<{ userId: string; planTier: PlanTier; creditsBalance: number }> {
  const customerId = asCustomerId(session.customer);
  const userId = await resolveUserId({
    userId: session.metadata?.userId,
    clientReferenceId: session.client_reference_id,
    customerId,
    email: sessionEmail(session),
  });

  if (!userId) {
    throw new Error("User not found for checkout session");
  }

  if (expectedUserId && userId !== expectedUserId) {
    throw new Error("Checkout session belongs to another user");
  }

  if (isPlanCheckoutSession(session)) {
    const planTier = planTierFromMetadata(session.metadata);
    const subscriptionId = asSubscriptionId(session.subscription);
    await cancelPreviousSubscription(subscriptionId, userId);
    await applyPaidPlan({
      userId,
      planTier,
      ledgerId: session.id,
      customerId,
      subscriptionId,
    });
  } else {
    const creditsToAdd = parseCredits(session.metadata?.creditsToAdd || session.metadata?.credits);
    if (!creditsToAdd) {
      throw new Error("Missing creditsToAdd in session metadata");
    }
    await addCreditsToProfile(userId, creditsToAdd, session.id);
  }

  const billing = await readProfileBilling(userId);
  if (!billing) {
    throw new Error("Profile was not updated after checkout");
  }
  return { userId, ...billing };
}

export async function fulfillCheckoutAsUser(
  client: SupabaseClient,
  session: Stripe.Checkout.Session,
  userId: string
): Promise<{ userId: string; planTier: PlanTier; creditsBalance: number }> {
  if (isPlanCheckoutSession(session)) {
    const planTier = planTierFromMetadata(session.metadata);
    await applyPaidPlanAsUser(client, {
      userId,
      planTier,
      ledgerId: session.id,
      customerId: asCustomerId(session.customer),
      subscriptionId: asSubscriptionId(session.subscription),
    });
    const billing = await readProfileBilling(userId, client);
    return {
      userId,
      planTier: billing?.planTier ?? planTier,
      creditsBalance: billing?.creditsBalance ?? PLAN_PRICES[planTier].monthlyCredits,
    };
  }

  const creditsToAdd = parseCredits(session.metadata?.creditsToAdd || session.metadata?.credits);
  if (!creditsToAdd) {
    throw new Error("Missing creditsToAdd in session metadata");
  }

  const { error } = await client.rpc("add_profile_credits", {
    p_user_id: userId,
    p_credits: creditsToAdd,
    p_stripe_session_id: session.id,
  });
  if (error) {
    throw new Error(adminWriteError(error));
  }

  const billing = await readProfileBilling(userId, client);
  if (!billing) {
    throw new Error("Profile was not updated after checkout");
  }
  return { userId, ...billing };
}
