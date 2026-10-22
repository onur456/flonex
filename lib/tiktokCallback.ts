import { NextResponse, type NextRequest } from "next/server";
import { appOrigin } from "@/lib/meta";
import { verifyOAuthStatePayload } from "@/lib/oauthState";
import { saveTikTokConnection } from "@/lib/socialStore";
import { adminRest } from "@/lib/supabaseAdmin";
import {
  exchangeTikTokCode,
  fetchTikTokProfile,
  isTikTokConfigured,
  isTikTokDesktopRedirect,
  TIKTOK_CALLBACK_PATH,
  TIKTOK_PRODUCTION_REDIRECT_URI,
  type TikTokProfile,
} from "@/lib/tiktok";

function dashboardUrl(request: NextRequest, extra: Record<string, string>): URL {
  const target = new URL("/?tab=social", `${appOrigin(request.url, request.headers)}/`);
  target.searchParams.set("view", "social");
  for (const [key, value] of Object.entries(extra)) {
    if (value) target.searchParams.set(key, value);
    else target.searchParams.delete(key);
  }
  return target;
}

function redirectHome(request: NextRequest, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.redirect(dashboardUrl(request, extra), 302);
}

const CLIENT_STATE = /^flonex_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_(\d+)$/i;
const CLIENT_STATE_TTL_MS = 10 * 60 * 1000;

function resolveTikTokOAuthUser(
  state: string | null
): { userId: string; pkceVerifier?: string } | null {
  const signed = verifyOAuthStatePayload(state);
  if (signed) return signed;
  if (!state) return null;
  const match = CLIENT_STATE.exec(state);
  if (!match) return null;
  const issued = Number(match[2]);
  if (!Number.isFinite(issued) || Date.now() - issued > CLIENT_STATE_TTL_MS) return null;
  return { userId: match[1] };
}

/** redirect_uri в обмене кода должен совпасть с тем, что ушло в Login Kit. */
export function tiktokCallbackRedirectUri(request: NextRequest): string {
  const path = request.nextUrl.pathname.replace(/\/+$/, "") || TIKTOK_CALLBACK_PATH;
  const fromRequest = `${appOrigin(request.url, request.headers)}${path}`;
  if (isTikTokDesktopRedirect(fromRequest)) return fromRequest;
  if (path === TIKTOK_CALLBACK_PATH) return TIKTOK_PRODUCTION_REDIRECT_URI;
  return `https://flonex.vercel.app${path}`;
}

async function markProfileTikTok(userId: string): Promise<void> {
  const currentRes = await adminRest<{ connected_social_accounts?: unknown }[]>(
    `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=connected_social_accounts`
  );
  const current = Array.isArray(currentRes.data?.[0]?.connected_social_accounts)
    ? currentRes.data[0].connected_social_accounts.filter((item): item is string => typeof item === "string")
    : [];
  const social = current.includes("tiktok") ? current : [...current, "tiktok"];

  await adminRest(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      connected_social_accounts: social,
      updated_at: new Date().toISOString(),
    }),
  });
}

/**
 * GET-обработчик Login Kit: код → токен → social_accounts → 302 в Studio.
 * Проверка тарифа уже сделана на /start. Здесь не трогаем supabase-js:
 * GET с TikTok не должен тащить чужие заголовки в запись.
 */
export async function handleTikTokOAuthCallback(request: NextRequest): Promise<NextResponse> {
  const params = request.nextUrl.searchParams;

  const oauthError = params.get("error_description") || params.get("error");
  if (oauthError) {
    return redirectHome(request, { social: "error", message: oauthError, connected: "" });
  }

  if (!isTikTokConfigured) {
    return redirectHome(request, {
      social: "error",
      message: "TikTok не настроен",
      connected: "",
    });
  }

  const oauth = resolveTikTokOAuthUser(params.get("state"));
  if (!oauth) {
    return redirectHome(request, {
      social: "error",
      message: "Ссылка подключения истекла — нажмите Connect ещё раз",
      connected: "",
    });
  }

  const code = params.get("code")?.trim();
  if (!code) {
    return redirectHome(request, {
      social: "error",
      message: "TikTok не вернула код авторизации",
      connected: "",
    });
  }

  try {
    const redirectUri = tiktokCallbackRedirectUri(request);
    const tokens = await exchangeTikTokCode(code, redirectUri, oauth.pkceVerifier);
    const loaded = await fetchTikTokProfile(tokens.accessToken);
    const profile: TikTokProfile = {
      openId: loaded.openId || tokens.openId,
      username: loaded.username || "TikTok",
      avatarUrl: loaded.avatarUrl,
    };

    await saveTikTokConnection(oauth.userId, {
      openId: profile.openId,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });

    try {
      await markProfileTikTok(oauth.userId);
    } catch (profileSyncError) {
      console.warn("[tiktok/callback] profile flag skipped", profileSyncError);
    }

    return redirectHome(request, {
      connected: "tiktok",
      social: "connected",
      accounts: "tiktok",
      ...(profile.username ? { page: profile.username } : {}),
    });
  } catch (error) {
    console.error("[tiktok/callback]", error);
    return redirectHome(request, {
      social: "error",
      message: error instanceof Error ? error.message : "Не удалось подключить TikTok",
      connected: "",
    });
  }
}
