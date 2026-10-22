/** Client-safe TikTok Web OAuth v2 helpers. No Node APIs, no TikTok JS SDK. */

export const TIKTOK_WEB_AUTHORIZE_URL = "https://www.tiktok.com/v2/auth/authorize/";
export const TIKTOK_WEB_REDIRECT_URI = "https://flonex.vercel.app/api/social/oauth/tiktok/callback";
export const TIKTOK_WEB_SCOPES = "user.info.basic,video.upload,video.publish";

export function publicTikTokClientKey(): string {
  return (process.env.NEXT_PUBLIC_TIKTOK_CLIENT_KEY ?? "").trim();
}

export function tiktokWebRedirectUri(): string {
  if (typeof window === "undefined") return TIKTOK_WEB_REDIRECT_URI;
  const { hostname, origin } = window.location;
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return `${origin}/api/social/oauth/tiktok/callback`;
  }
  return TIKTOK_WEB_REDIRECT_URI;
}

export function buildTikTokWebAuthorizeUrl(clientKey: string, state: string, redirectUri: string): string {
  const params = new URLSearchParams({
    client_key: clientKey,
    scope: TIKTOK_WEB_SCOPES,
    response_type: "code",
    redirect_uri: redirectUri,
    state,
    prompt: "consent",
  });
  return `${TIKTOK_WEB_AUTHORIZE_URL}?${params.toString()}`;
}
