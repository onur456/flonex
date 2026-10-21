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

function looksLikeUserId(value: string | null | undefined): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim()
  );
}

function planTierFromMetadata(metadata: Stripe.Metadata | null | undefined): PaidPlanTier {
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
      console.error("[stripe-webhook] auth.admin.listUsers failed:", error.message);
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
    console.warn("[stripe-webhook] stripe_customer_id lookup skipped:", error.message);
    return null;
  }
  return typeof data?.id === "string" ? data.id : null;
}

async function resolveUserId(options: {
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

async function upsertProfilePlan(options: {
  userId: string;
  planTier: PaidPlanTier;
  credits: number;
  customerId: string | null;
  subscriptionId: string | null;
}) {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");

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

  const { error } = await supabase.from("profiles").upsert(fullPatch, { onConflict: "id" });
  if (!error) return;

  console.warn("[stripe-webhook] full profile upsert failed, retrying core columns:", error.message);
  const { error: retryError } = await supabase.from("profiles").upsert(
    {
      id: userId,
      plan_tier: planTier,
      credits,
      credits_balance: credits,
      updated_at: now,
    },
    { onConflict: "id" }
  );
  if (retryError) throw new Error(retryError.message);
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
    console.warn("[stripe-webhook] credit_purchases insert skipped:", ledgerError.message);
  }

  await upsertProfilePlan({
    userId,
    planTier,
    credits,
    customerId,
    subscriptionId,
  });

  console.log("[stripe-webhook] Plan applied via fallback", {
    userId,
    planTier,
    credits,
    ledgerId,
  });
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
      const isPlanCheckout =
        session.metadata?.kind === "plan" || session.mode === "subscription";

      if (
        !isPlanCheckout &&
        session.payment_status &&
        session.payment_status !== "paid" &&
        session.payment_status !== "no_payment_required"
      ) {
        console.warn(
          "[stripe-webhook] Ignoring unpaid checkout session",
          session.id,
          session.payment_status
        );
        return NextResponse.json({ received: true });
      }

      const customerId = asCustomerId(session.customer);
      const userId = await resolveUserId({
        userId: session.metadata?.userId,
        clientReferenceId: session.client_reference_id,
        customerId,
        email: sessionEmail(session),
      });

      if (isPlanCheckout) {
        if (!userId) {
          console.error("[stripe-webhook] checkout.session.completed: user not found", {
            sessionId: session.id,
            metadata: session.metadata,
            clientReferenceId: session.client_reference_id,
            email: sessionEmail(session),
          });
          return NextResponse.json({ error: "User not found for checkout session" }, { status: 400 });
        }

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
        console.log("[stripe-webhook] checkout.session.completed upgraded user", {
          userId,
          planTier,
          sessionId: session.id,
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
      return NextResponse.json({ received: true });
    }

    if (event.type === "customer.subscription.created") {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = asCustomerId(subscription.customer);
      let email: string | null = null;
      if (customerId) {
        try {
          const customer = await getStripe().customers.retrieve(customerId);
          if (!customer.deleted && "email" in customer) {
            email = customer.email?.trim().toLowerCase() || null;
          }
        } catch (error) {
          console.warn("[stripe-webhook] could not load Stripe customer for subscription.created", error);
        }
      }

      const userId = await resolveUserId({
        userId: subscription.metadata?.userId,
        customerId,
        email,
      });

      if (userId) {
        await applyPaidPlan({
          userId,
          planTier: planTierFromMetadata(subscription.metadata),
          ledgerId: `sub_created_${subscription.id}`,
          customerId,
          subscriptionId: subscription.id,
        });
        console.log("[stripe-webhook] customer.subscription.created upgraded user", {
          userId,
          subscriptionId: subscription.id,
        });
      } else {
        console.log(
          "[stripe-webhook] customer.subscription.created acknowledged without profile match",
          subscription.id
        );
      }

      return NextResponse.json({ received: true });
    }

    if (event.type === "invoice.paid") {
      const invoice = event.data.object as Stripe.Invoice;
      if (invoice.billing_reason !== "subscription_cycle") {
        return NextResponse.json({ received: true });
      }

      const subscriptionId = invoiceSubscriptionId(invoice);
      if (!subscriptionId) return NextResponse.json({ received: true });

      const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
      const userId = await resolveUserId({
        userId: subscription.metadata?.userId,
        customerId: asCustomerId(invoice.customer),
        email: invoice.customer_email,
      });
      const planTier = planTierFromMetadata(subscription.metadata);
      if (!userId) {
        console.warn("[stripe-webhook] Renewal invoice without matching user", subscriptionId);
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
      const userId = await resolveUserId({
        userId: subscription.metadata?.userId,
        customerId: asCustomerId(subscription.customer),
      });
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
