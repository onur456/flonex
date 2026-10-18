import type { NextRequest } from "next/server";
import {
  CANVA_NOT_CONFIGURED,
  canvaRedirectUri,
  exchangeCanvaCode,
  fetchCanvaProfile,
  isCanvaConfigured,
} from "@/lib/canva";
import { attachPendingCanvaCookie } from "@/lib/canvaPending";
import { redirectToStudio } from "@/lib/canvaRoute";
import { saveCanvaConnection } from "@/lib/canvaStore";
import { verifyOAuthState } from "@/lib/oauthState";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failure(request: NextRequest, message: string) {
  return redirectToStudio(request.url, { canva: "error", message });
}

/**
 * Callback OAuth Canva. Приходит обычным переходом браузера на 127.0.0.1
 * (Canva не пускает localhost), поэтому пользователя узнаём по `state`, а
 * после сохранения токенов возвращаем на основной адрес приложения.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  const oauthError = params.get("error_description") || params.get("error");
  if (oauthError) return failure(request, oauthError);
  if (!isCanvaConfigured) return failure(request, CANVA_NOT_CONFIGURED);

  const state = params.get("state");
  const userId = verifyOAuthState(state);
  if (!state || !userId) {
    return failure(request, "Ссылка подключения Canva истекла или повреждена — нажмите Connect Canva ещё раз");
  }

  const code = params.get("code");
  if (!code) return failure(request, "Canva не вернула код авторизации");

  try {
    const tokens = await exchangeCanvaCode(code, state, canvaRedirectUri(request.url));
    const profile = await fetchCanvaProfile(tokens.accessToken).catch(() => ({ displayName: null }));
    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        await saveCanvaConnection(admin, userId, tokens, profile.displayName);
        return redirectToStudio(request.url, { canva: "connected" });
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (!/invalid api key|jwt|api key/i.test(message)) throw error;
        console.warn("[canva/oauth/callback] service_role rejected, finishing via user session", message);
      }
    }

    const response = redirectToStudio(request.url, { canva: "connected" });
    return attachPendingCanvaCookie(
      response,
      { userId, tokens, displayName: profile.displayName },
      new URL(request.url).protocol === "https:"
    );
  } catch (error) {
    console.error("[canva/oauth/callback]", error);
    return failure(request, error instanceof Error ? error.message : "Не удалось подключить Canva");
  }
}
