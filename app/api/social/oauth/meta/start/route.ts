import { NextResponse, type NextRequest } from "next/server";
import { assertSocialSlot, toBillingResponse } from "@/lib/billing";
import { buildMetaAuthorizeUrl, isMetaConfigured, metaRedirectUri } from "@/lib/meta";
import { createMetaOAuthSession, META_OAUTH_COOKIE } from "@/lib/oauthState";
import { getRequestAuth } from "@/lib/supabaseRequest";

export const runtime = "nodejs";

/**
 * Выдаёт ссылку на диалог Meta. Отдельный шаг нужен потому, что личность
 * пользователя известна только здесь — по токену в заголовке. Дальше её несёт
 * httpOnly cookie, а в `state` едет случайный CSRF nonce.
 *
 * `redirectUri` возвращаем вместе со ссылкой: если адрес не добавлен в Valid
 * OAuth Redirect URIs, Meta покажет ошибку, и знать точное значение полезно.
 */
export async function POST(request: NextRequest) {
  const auth = await getRequestAuth(request);

  if (!auth) {
    return NextResponse.json(
      { error: "Sign in to connect social accounts" },
      { status: 401 }
    );
  }

  if (!isMetaConfigured) {
    return NextResponse.json(
      { error: "Meta is not configured: META_CLIENT_ID and META_CLIENT_SECRET are required" },
      { status: 500 }
    );
  }

  try {
    await assertSocialSlot(auth.client, auth.userId, ["facebook", "instagram"]);
  } catch (error) {
    return toBillingResponse(error);
  }

  const redirectUri = metaRedirectUri(request.url, request.headers);
  const { state, cookie } = createMetaOAuthSession(auth.userId);
  const response = NextResponse.json({
    url: buildMetaAuthorizeUrl(redirectUri, state),
    redirectUri,
  });

  response.cookies.set(META_OAUTH_COOKIE, cookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: redirectUri.startsWith("https://"),
    path: "/",
    maxAge: 10 * 60,
  });

  return response;
}
