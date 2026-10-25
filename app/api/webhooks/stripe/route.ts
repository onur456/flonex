import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  applyPaidPlan,
  asCustomerId,
  asSubscriptionId,
  fulfillCheckoutSession,
  isPlanCheckoutSession,
  planTierFromMetadata,
  resolveUserId,
} from "@/lib/stripeBilling";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const raw = invoice as Stripe.Invoice & {
    subscription?: unknown;
    parent?: { subscription_details?: { subscription?: unknown } };
  };
  return asSubscriptionId(raw.subscription) ?? asSubscriptionId(raw.parent?.subscription_details?.subscription);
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
      { error: "STRIPE_WEBHOOK_SECRET is missing from .env.local" },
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

      if (
        !isPlanCheckoutSession(session) &&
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

      const result = await fulfillCheckoutSession(session);
      console.log("[stripe-webhook] checkout.session.completed upgraded user", result);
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
