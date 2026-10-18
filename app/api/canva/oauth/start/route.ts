import { NextResponse, type NextRequest } from "next/server";
import { buildCanvaAuthorizeUrl, canvaRedirectUri } from "@/lib/canva";
import { requireCanvaContext } from "@/lib/canvaRoute";
import { createOAuthState } from "@/lib/oauthState";

export const runtime = "nodejs";

/** Ссылка на согласие Canva. Id пользователя едет в подписанном `state`, из него же выводится PKCE verifier. */
export async function POST(request: NextRequest) {
  const context = await requireCanvaContext(request);
  if (context instanceof NextResponse) return context;

  const redirectUri = canvaRedirectUri(request.url);
  return NextResponse.json({
    url: buildCanvaAuthorizeUrl(redirectUri, createOAuthState(context.userId)),
    redirectUri,
  });
}
