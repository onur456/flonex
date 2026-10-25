import { NextResponse, type NextRequest } from "next/server";
import { assertSocialSlot, toBillingResponse } from "@/lib/billing";
import { createOAuthState } from "@/lib/oauthState";
import { getRequestAuth } from "@/lib/supabaseRequest";
import { buildTikTokAuthorizeUrl, isTikTokConfigured, tiktokRedirectUri } from "@/lib/tiktok";

export const runtime = "nodejs";

/**
 * Ссылка на Login Kit. Id пользователя едет в подписанном `state`: callback
 * приходит обычным редиректом без заголовка Authorization.
 */
export async function POST(request: NextRequest) {
  const auth = await getRequestAuth(request);

  if (!auth) {
    return NextResponse.json(
      { error: "Sign in to connect social accounts" },
      { status: 401 }
    );
  }

  if (!isTikTokConfigured) {
    return NextResponse.json(
      { error: "TikTok is not configured: NEXT_PUBLIC_TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET are required" },
      { status: 500 }
    );
  }

  try {
    await assertSocialSlot(auth.client, auth.userId, ["tiktok"]);
  } catch (error) {
    return toBillingResponse(error);
  }

  const redirectUri = tiktokRedirectUri();
  const state = createOAuthState(auth.userId);
  console.info("[tiktok] authorize redirect_uri", redirectUri);

  return NextResponse.json({
    url: buildTikTokAuthorizeUrl(redirectUri, state),
    redirectUri,
    state,
  });
}
