import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { getRequestAuth } from "@/lib/supabaseRequest";
import { fulfillCheckoutSession, readProfileBilling } from "@/lib/stripeBilling";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function readSessionId(body: unknown, requestUrl: string): string | null {
  if (body && typeof body === "object" && "sessionId" in body) {
    const value = (body as { sessionId?: unknown }).sessionId;
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  const fromQuery = new URL(requestUrl).searchParams.get("session_id");
  return fromQuery?.trim() || null;
}

export async function POST(request: Request) {
  try {
    const auth = await getRequestAuth(request);
    if (!auth) {
      return NextResponse.json({ error: "Войдите в аккаунт" }, { status: 401 });
    }

    const sessionId = readSessionId(await request.json().catch(() => ({})), request.url);
    if (!sessionId) {
      return NextResponse.json({ error: "sessionId обязателен" }, { status: 400 });
    }

    const session = await getStripe().checkout.sessions.retrieve(sessionId);

    if (session.status && session.status !== "complete") {
      return NextResponse.json(
        { error: "Оплата ещё не завершена", status: session.status },
        { status: 409 }
      );
    }

    const result = await fulfillCheckoutSession(session, auth.userId);
    return NextResponse.json({
      ok: true,
      planTier: result.planTier,
      creditsBalance: result.creditsBalance,
    });
  } catch (error) {
    console.error("[checkout-confirm] Failed:", error);
    return NextResponse.json(
      {
        error:
          "Не удалось подтвердить оплату: " +
          (error instanceof Error ? error.message : ""),
      },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  const auth = await getRequestAuth(request);
  if (!auth) {
    return NextResponse.json({ error: "Войдите в аккаунт" }, { status: 401 });
  }
  const billing = await readProfileBilling(auth.userId);
  return NextResponse.json({
    planTier: billing?.planTier ?? "free",
    creditsBalance: billing?.creditsBalance ?? 0,
  });
}
