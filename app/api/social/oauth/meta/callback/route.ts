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
        "Meta is not configured: META_CLIENT_ID and META_CLIENT_SECRET are required"
      );
    }

    const userId = verifyMetaOAuthSession(
      request.cookies.get(META_OAUTH_COOKIE)?.value,
      params.get("state")
    );
    if (!userId) {
      return failure(
        request,
        "The connect link expired or is invalid — click Connect again",
        { error: "invalid_state" }
      );
    }

    const code = params.get("code");
    if (!code) {
      return failure(request, "Meta did not return an authorization code", { error: "missing_code" });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return failure(request, "SUPABASE_SERVICE_ROLE_KEY is missing on the server");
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
        `Missing permission ${discovery.missingRequired.join(", ")}. Click Connect again and allow access to Pages.`,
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
        "This account has no Facebook Pages. Create a Page and try connecting again.",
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
              "Instagram is not connected: this Page has no professional Instagram account",
          }),
    });
  } catch (error) {
    console.error("[social/oauth/meta/callback]", redactSecrets(String(error)));
    return failure(
      request,
      error instanceof Error ? error.message : "Could not connect Meta"
    );
  }
}
