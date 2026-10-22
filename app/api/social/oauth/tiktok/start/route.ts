import { NextResponse, type NextRequest } from "next/server";
import { assertSocialSlot, toBillingResponse } from "@/lib/billing";
import { createOAuthState } from "@/lib/oauthState";
import { getRequestAuth } from "@/lib/supabaseRequest";
import {
  buildTikTokAuthorizeUrl,
  createTikTokPkce,
  isTikTokConfigured,
  isTikTokDesktopRedirect,
  tiktokRedirectUri,
} from "@/lib/tiktok";

export const runtime = "nodejs";

/**
 * Ссылка на Login Kit. Id пользователя едет в подписанном `state`: callback
 * приходит обычным редиректом без заголовка Authorization.
 */
export async function POST(request: NextRequest) {
  const auth = await getRequestAuth(request);

  if (!auth) {
    return NextResponse.json(
      { error: "Войдите в аккаунт, чтобы подключить соцсети" },
      { status: 401 }
    );
  }

  if (!isTikTokConfigured) {
    return NextResponse.json(
      { error: "TikTok не настроен: нужны NEXT_PUBLIC_TIKTOK_CLIENT_KEY и TIKTOK_CLIENT_SECRET" },
      { status: 500 }
    );
  }

  try {
    await assertSocialSlot(auth.client, auth.userId, ["tiktok"]);
  } catch (error) {
    return toBillingResponse(error);
  }

  const redirectUri = tiktokRedirectUri(request.url, request.headers);
  const pkce = isTikTokDesktopRedirect(redirectUri) ? createTikTokPkce() : null;
  const state = createOAuthState(auth.userId, pkce ? { pkceVerifier: pkce.verifier } : undefined);
  console.info("[tiktok] authorize redirect_uri", redirectUri, pkce ? "pkce" : "web");

  return NextResponse.json({
    url: buildTikTokAuthorizeUrl(redirectUri, state, pkce?.challenge),
    redirectUri,
    state,
  });
}
