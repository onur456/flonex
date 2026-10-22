import { NextResponse, type NextRequest } from "next/server";
import { appOrigin } from "@/lib/meta";
import { assertSocialSlot, BillingError, syncProfileConnections } from "@/lib/billing";
import { verifyOAuthStatePayload } from "@/lib/oauthState";
import { saveTikTokConnection } from "@/lib/socialStore";
import { adminRest, adminWriteError, getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  exchangeTikTokCode,
  fetchTikTokProfile,
  isTikTokConfigured,
  isTikTokDesktopRedirect,
  TIKTOK_CALLBACK_PATH,
  TIKTOK_PRODUCTION_REDIRECT_URI,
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

async function markProfileTikTok(
  userId: string,
  tokens: { accessToken: string; openId: string }
): Promise<void> {
  const currentRes = await adminRest<{ connected_social_accounts?: unknown }[]>(
    `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=connected_social_accounts`
  );
  const current = Array.isArray(currentRes.data?.[0]?.connected_social_accounts)
    ? currentRes.data[0].connected_social_accounts.filter((item): item is string => typeof item === "string")
    : [];
  const social = current.includes("tiktok") ? current : [...current, "tiktok"];
  const path = `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`;
  const updatedAt = new Date().toISOString();

  const withExtras = await adminRest(path, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      connected_social_accounts: social,
      tiktok_open_id: tokens.openId,
      tiktok_access_token: tokens.accessToken,
      updated_at: updatedAt,
    }),
  });
  if (withExtras.ok) return;

  await adminRest(path, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      connected_social_accounts: social,
      updated_at: updatedAt,
    }),
  });
}

/**
 * GET-обработчик Login Kit: код → токен → social_accounts + profiles → 302 в Studio.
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
      message: "TikTok не настроен: нужны NEXT_PUBLIC_TIKTOK_CLIENT_KEY и TIKTOK_CLIENT_SECRET",
      connected: "",
    });
  }

  const oauth = resolveTikTokOAuthUser(params.get("state"));
  if (!oauth) {
    return redirectHome(request, {
      social: "error",
      message: "Ссылка подключения истекла или повреждена — нажмите Connect ещё раз",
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

  const admin = getSupabaseAdmin();
  if (!admin) {
    return redirectHome(request, {
      social: "error",
      message: "На сервере нет SUPABASE_SERVICE_ROLE_KEY",
      connected: "",
    });
  }

  try {
    const redirectUri = tiktokCallbackRedirectUri(request);
    const tokens = await exchangeTikTokCode(code, redirectUri, oauth.pkceVerifier);
    const profile = await fetchTikTokProfile(tokens.accessToken);
    const openId = tokens.openId || profile.openId;
    await assertSocialSlot(admin, oauth.userId, ["tiktok"]);

    await saveTikTokConnection(admin, oauth.userId, {
      openId,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });
    await syncProfileConnections(admin, oauth.userId);
    await markProfileTikTok(oauth.userId, { accessToken: tokens.accessToken, openId });

    return redirectHome(request, {
      connected: "tiktok",
      social: "connected",
      accounts: "tiktok",
      ...(profile.username ? { page: profile.username } : {}),
    });
  } catch (error) {
    console.error("[tiktok/callback]", error);
    const message =
      error instanceof BillingError
        ? error.message
        : adminWriteError(error) || (error instanceof Error ? error.message : "Не удалось подключить TikTok");
    return redirectHome(request, {
      social: "error",
      message,
      connected: "",
    });
  }
}
