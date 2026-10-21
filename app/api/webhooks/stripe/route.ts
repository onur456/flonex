import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { PLAN_PRICES, isPaidPlan, type PaidPlanTier } from "@/lib/credits";
import { getStripe } from "@/lib/stripe";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseCredits(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return null;
  return parsed;
}

async function addCreditsToProfile(
  userId: string,
  creditsToAdd: number,
  stripeSessionId: string
) {
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    console.error(
      "[stripe-webhook] SUPABASE_SERVICE_ROLE_KEY is missing; cannot update profiles"
    );
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");
  }

  const { data, error } = await supabase.rpc("add_profile_credits", {
    p_user_id: userId,
    p_credits: creditsToAdd,
    p_stripe_session_id: stripeSessionId,
  });

  if (!error) {
    console.log("[stripe-webhook] Credits added via RPC", {
      userId,
      creditsToAdd,
      nextCredits: data,
      stripeSessionId,
    });
    return;
  }

  console.warn(
    "[stripe-webhook] add_profile_credits RPC unavailable, using fallback:",
    error.message
  );

  const { error: ledgerError } = await supabase.from("credit_purchases").insert({
    user_id: userId,
    stripe_session_id: stripeSessionId,
    credits: creditsToAdd,
  });

  if (ledgerError && ledgerError.code !== "23505") {
    console.error("[stripe-webhook] credit_purchases insert failed:", ledgerError);
    throw new Error(ledgerError.message);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("credits_balance, credits")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    console.error("[stripe-webhook] profiles lookup failed:", profileError);
    throw new Error(profileError.message);
  }

  const currentCredits =
    typeof profile?.credits_balance === "number"
      ? profile.credits_balance
      : typeof profile?.credits === "number"
        ? profile.credits
        : 0;

  const nextCredits =
    ledgerError?.code === "23505"
      ? currentCredits
      : currentCredits + creditsToAdd;

  const { error: upsertError } = await supabase.from("profiles").upsert(
    {
      id: userId,
      credits: nextCredits,
      credits_balance: nextCredits,
    },
    { onConflict: "id" }
  );

  if (upsertError) {
    console.error("[stripe-webhook] profiles upsert failed:", upsertError);
    if (ledgerError?.code !== "23505") {
      await supabase
        .from("credit_purchases")
        .delete()
        .eq("stripe_session_id", stripeSessionId);
    }
    throw new Error(upsertError.message);
  }

  console.log("[stripe-webhook] Credits added", {
    userId,
    creditsToAdd,
    nextCredits,
    stripeSessionId,
  });
}

function asCustomerId(value: unknown): string | null {
  if (typeof value === "string" && value) return value;
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id: unknown }).id;
    return typeof id === "string" ? id : null;
  }
  return null;
}

function asSubscriptionId(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value === "object" && "id" in value) {
    const id = (value as { id: unknown }).id;
    return typeof id === "string" ? id : null;
  }
  return null;
}

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const raw = invoice as Stripe.Invoice & {
    subscription?: unknown;
    parent?: { subscription_details?: { subscription?: unknown } };
  };
  return asSubscriptionId(raw.subscription) ?? asSubscriptionId(raw.parent?.subscription_details?.subscription);
}

async function applyPaidPlan(options: {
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
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");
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
    console.log("[stripe-webhook] Plan applied via RPC", {
      userId,
      planTier,
      credits,
      ledgerId,
      nextCredits: data,
    });
    return;
  }

  console.warn("[stripe-webhook] apply_paid_plan RPC unavailable, using fallback:", error.message);

  const { error: ledgerError } = await supabase.from("credit_purchases").insert({
    user_id: userId,
    stripe_session_id: ledgerId,
    credits,
  });

  if (ledgerError && ledgerError.code !== "23505") {
    throw new Error(ledgerError.message);
  }

  const patch: Record<string, unknown> = {
    id: userId,
    plan_tier: planTier,
    updated_at: new Date().toISOString(),
  };
  if (customerId) patch.stripe_customer_id = customerId;
  if (subscriptionId) {
    patch.stripe_subscription_id = subscriptionId;
    patch.stripe_subscription_status = "active";
  }
  if (!ledgerError || ledgerError.code !== "23505") {
    patch.credits = credits;
    patch.credits_balance = credits;
  }

  const { error: upsertError } = await supabase.from("profiles").upsert(patch, { onConflict: "id" });
  if (upsertError) throw new Error(upsertError.message);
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
    console.warn("[stripe-webhook] could not cancel previous subscription", previous, error);
  }
}

async function downgradePlan(userId: string, subscriptionId: string | null) {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");

  const { data } = await supabase
    .from("profiles")
    .select("stripe_subscription_id")
    .eq("id", userId)
    .maybeSingle();

  if (subscriptionId && data?.stripe_subscription_id && data.stripe_subscription_id !== subscriptionId) {
    return;
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      plan_tier: "free",
      stripe_subscription_id: null,
      stripe_subscription_status: "canceled",
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (error) throw new Error(error.message);
}

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

  if (!webhookSecret) {
    console.error("[stripe-webhook] STRIPE_WEBHOOK_SECRET is missing");
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET не найден в .env.local" },
      { status: 500 }
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header" },
      { status: 400 }
    );
  }

  const rawBody = await request.text();
  let event: Stripe.Event;

  try {
    event = getStripe().webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret
    );
  } catch (error) {
    console.error("[stripe-webhook] Signature verification failed:", error);
    return NextResponse.json(
      {
        error:
          "Invalid Stripe signature: " +
          (error instanceof Error ? error.message : ""),
      },
      { status: 400 }
    );
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;

      if (session.payment_status && session.payment_status !== "paid") {
        console.warn(
          "[stripe-webhook] Ignoring unpaid checkout session",
          session.id,
          session.payment_status
        );
        return NextResponse.json({ received: true });
      }

      const userId = session.metadata?.userId || session.client_reference_id;
      const planTier = session.metadata?.planTier;

      if (session.metadata?.kind === "plan" || session.mode === "subscription") {
        if (!userId || !isPaidPlan(planTier)) {
          console.error("[stripe-webhook] Plan checkout missing userId or planTier", session.metadata);
          return NextResponse.json({ error: "Missing plan metadata" }, { status: 400 });
        }

        const subscriptionId = asSubscriptionId(session.subscription);
        await cancelPreviousSubscription(subscriptionId, userId);
        await applyPaidPlan({
          userId,
          planTier,
          ledgerId: session.id,
          customerId: asCustomerId(session.customer),
          subscriptionId,
        });
        return NextResponse.json({ received: true });
      }

      const creditsToAdd = parseCredits(
        session.metadata?.creditsToAdd || session.metadata?.credits
      );

      if (!userId || !creditsToAdd) {
        console.error(
          "[stripe-webhook] Missing userId or creditsToAdd in metadata",
          session.metadata
        );
        return NextResponse.json(
          { error: "Missing userId or creditsToAdd in session metadata" },
          { status: 400 }
        );
      }

      await addCreditsToProfile(userId, creditsToAdd, session.id);
    }

    if (event.type === "invoice.paid") {
      const invoice = event.data.object as Stripe.Invoice;
      if (invoice.billing_reason !== "subscription_cycle") {
        return NextResponse.json({ received: true });
      }

      const subscriptionId = invoiceSubscriptionId(invoice);
      if (!subscriptionId) return NextResponse.json({ received: true });

      const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
      const userId = subscription.metadata?.userId;
      const planTier = subscription.metadata?.planTier;
      if (!userId || !isPaidPlan(planTier)) {
        console.warn("[stripe-webhook] Renewal invoice without plan metadata", subscriptionId);
        return NextResponse.json({ received: true });
      }

      await applyPaidPlan({
        userId,
        planTier,
        ledgerId: invoice.id,
        customerId: asCustomerId(invoice.customer),
        subscriptionId,
      });
    }

    if (event.type === "customer.subscription.deleted") {
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata?.userId;
      if (userId) await downgradePlan(userId, subscription.id);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[stripe-webhook] Handler failed:", error);
    return NextResponse.json(
      {
        error:
          "Webhook handler failed: " +
          (error instanceof Error ? error.message : ""),
      },
      { status: 500 }
    );
  }
}
