import { NextResponse, type NextRequest } from "next/server";
import { assertSocialSlot, syncProfileConnections } from "@/lib/billing";
import {
  appOrigin,
  discoverManagedPages,
  exchangeCodeForToken,
  exchangeForLongLivedToken,
  isMetaConfigured,
  metaRedirectUri,
  redactSecrets,
  type MetaPage,
} from "@/lib/meta";
import { META_OAUTH_COOKIE, verifyMetaOAuthSession } from "@/lib/oauthState";
import { saveMetaConnection, saveSocialConnections } from "@/lib/socialStore";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function backToApp(
  request: NextRequest,
  params: Record<string, string>
): NextResponse {
  const target = new URL("/", appOrigin(request.url, request.headers));
  target.searchParams.set("view", "social");

  for (const [key, value] of Object.entries(params)) {
    if (value) target.searchParams.set(key, value);
  }

  const response = NextResponse.redirect(target);
  response.cookies.set(META_OAUTH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

function failure(
  request: NextRequest,
  message: string,
  extra: Record<string, string> = {}
): NextResponse {
  return backToApp(request, { social: "error", message, ...extra });
}

function pickPrimaryPage(pages: MetaPage[]): MetaPage {
  return pages.find((page) => page.instagram) ?? pages[0];
}

/**
 * Callback Meta OAuth. Пользователя определяем по httpOnly cookie + `state`,
 * не по сессии: браузер приходит редиректом без заголовка `Authorization`.
 */
export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;

    const oauthError = params.get("error_description") || params.get("error");
    if (oauthError) {
      return failure(request, oauthError, { error: "oauth_denied" });
    }

    if (!isMetaConfigured) {
      return failure(
        request,
        "Meta не настроена: нужны META_CLIENT_ID и META_CLIENT_SECRET"
      );
    }

    const userId = verifyMetaOAuthSession(
      request.cookies.get(META_OAUTH_COOKIE)?.value,
      params.get("state")
    );
    if (!userId) {
      return failure(
        request,
        "Ссылка подключения истекла или повреждена — нажмите Connect ещё раз",
        { error: "invalid_state" }
      );
    }

    const code = params.get("code");
    if (!code) {
      return failure(request, "Meta не вернула код авторизации", { error: "missing_code" });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return failure(request, "На сервере нет SUPABASE_SERVICE_ROLE_KEY");
    }

    const shortLived = await exchangeCodeForToken(
      code,
      metaRedirectUri(request.url, request.headers)
    );
    const userToken = await exchangeForLongLivedToken(shortLived.accessToken);
    const discovery = await discoverManagedPages(userToken.accessToken);

    if (discovery.missingRequired.length > 0) {
      console.error("[social/oauth/meta/callback] missing permissions", {
        missing: discovery.missingRequired,
        granted: discovery.granted,
        declined: discovery.declined,
      });
      return failure(
        request,
        `Нет права ${discovery.missingRequired.join(", ")}. Нажмите Connect ещё раз и разрешите доступ к Pages.`,
        { error: "missing_permissions" }
      );
    }

    if (discovery.pages.length === 0) {
      console.error("[social/oauth/meta/callback] no_pages", {
        granted: discovery.granted,
        declined: discovery.declined,
        scopes: discovery.scopes,
        granularPageIds: discovery.granularPageIds,
        raw: discovery.raw,
      });
      return failure(
        request,
        "Facebook не отдал страницы. В диалоге выберите Pages, проверьте что вы админ страницы, а приложение в Live mode или вы добавлены как tester.",
        { error: "no_pages" }
      );
    }

    const page = pickPrimaryPage(discovery.pages);
    const wanted = page.instagram ? ["facebook", "instagram"] : ["facebook"];
    const allowed = await assertSocialSlot(admin, userId, wanted);
    const platforms = await saveMetaConnection(admin, userId, page, allowed);
    await saveSocialConnections(admin, userId, discovery.pages, {
      scopes: discovery.scopes,
      expiresIn: userToken.expiresIn,
    });
    await syncProfileConnections(admin, userId);

    return backToApp(request, {
      social: "connected",
      accounts: platforms.join(","),
      page: page.name,
      ...(page.instagram
        ? {}
        : {
            message:
              "Instagram не подключён: к странице не привязан профессиональный аккаунт Instagram",
          }),
    });
  } catch (error) {
    console.error("[social/oauth/meta/callback]", redactSecrets(String(error)));
    return failure(
      request,
      error instanceof Error ? error.message : "Не удалось подключить Meta"
    );
  }
}
