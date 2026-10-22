import { createHash, randomBytes } from "node:crypto";
import { appOrigin } from "./meta";
import type { SocialMediaType } from "./social";

/**
 * TikTok Login Kit + Content Posting API.
 * Access-токен живёт около суток, refresh — до года. Публикация идёт
 * `PULL_FROM_URL`: TikTok сам скачивает файл с нашего домена, поэтому
 * `flonex.vercel.app` должен быть верифицирован в URL properties.
 *
 * Непроверенное приложение может постить только в SELF_ONLY — это ограничение
 * TikTok, а не нашей логики. После App Review появится PUBLIC_TO_EVERYONE.
 */
const OPEN_API = "https://open.tiktokapis.com";

function readCredential(value: string | undefined): string {
  return (value ?? "").trim().replace(/^['"]+|['"]+$/g, "");
}

export const tiktokClientKey = readCredential(
  process.env.NEXT_PUBLIC_TIKTOK_CLIENT_KEY || process.env.TIKTOK_CLIENT_KEY
);
export const tiktokClientSecret = readCredential(process.env.TIKTOK_CLIENT_SECRET);
export const isTikTokConfigured = Boolean(tiktokClientKey && tiktokClientSecret);

export const TIKTOK_CALLBACK_PATH = "/api/auth/tiktok/callback";
export const TIKTOK_PRODUCTION_REDIRECT_URI = `https://flonex.vercel.app${TIKTOK_CALLBACK_PATH}`;

/** Login Kit Web. video.upload/video.publish требуют Content Posting API в портале — без него TikTok показывает client_key. */
export const TIKTOK_SCOPES = ["user.info.basic"];

export function tiktokRedirectUri(requestUrl: string, headers?: Headers): string {
  const local = `${appOrigin(requestUrl, headers)}${TIKTOK_CALLBACK_PATH}`;
  if (isTikTokDesktopRedirect(local)) return local;
  return TIKTOK_PRODUCTION_REDIRECT_URI;
}

export function isTikTokDesktopRedirect(redirectUri: string): boolean {
  try {
    const { hostname } = new URL(redirectUri);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch {
    return false;
  }
}

/** TikTok desktop/localhost требует PKCE: challenge = hex(SHA256(verifier)), не base64url. */
export function createTikTokPkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("hex");
  return { verifier, challenge };
}

export function buildTikTokAuthorizeUrl(
  redirectUri: string,
  state: string,
  codeChallenge?: string
): string {
  const params = new URLSearchParams({
    client_key: tiktokClientKey,
    response_type: "code",
    scope: TIKTOK_SCOPES.join(","),
    redirect_uri: redirectUri,
    state,
  });

  if (codeChallenge) {
    params.set("code_challenge", codeChallenge);
    params.set("code_challenge_method", "S256");
  }

  return `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
}

interface TikTokErrorBody {
  error?: string | { code?: string; message?: string };
  error_description?: string;
  message?: string;
}

function tiktokError(status: number, body: unknown): Error {
  const record = (body ?? {}) as TikTokErrorBody;
  const nested = typeof record.error === "object" ? record.error : null;
  const code = nested?.code || (typeof record.error === "string" ? record.error : "");
  const message =
    record.error_description ||
    nested?.message ||
    (typeof record.error === "string" ? record.error : null) ||
    record.message ||
    `TikTok ответил ${status}`;

  const text = `${message} ${code}`.toLowerCase();
  if (
    text.includes("invalid api key") ||
    text.includes("invalid_client") ||
    code === "invalid_client"
  ) {
    return new Error(
      "TikTok Client Key и Client Secret должны быть из одной пары Sandbox (или оба из Production)."
    );
  }

  return new Error(code && code !== "ok" ? `${message} (${code})` : message);
}

async function tiktokFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store" });
  const body = await res.json().catch(() => null);

  if (!res.ok) {
    throw tiktokError(res.status, body);
  }

  const nested = (body as TikTokErrorBody | null)?.error;
  if (nested && typeof nested === "object" && nested.code && nested.code !== "ok") {
    throw tiktokError(res.status, body);
  }

  return body as T;
}

export interface TikTokTokens {
  accessToken: string;
  refreshToken: string | null;
  openId: string;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  open_id?: string;
  error?: string;
  error_description?: string;
}

async function parseTokenResponse(data: TokenResponse): Promise<TikTokTokens> {
  if (!data.access_token) {
    throw tiktokError(400, data);
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? null,
    openId: data.open_id ?? "",
  };
}

export async function exchangeTikTokCode(
  code: string,
  redirectUri: string,
  codeVerifier?: string
): Promise<TikTokTokens> {
  const body = new URLSearchParams({
    client_key: tiktokClientKey,
    client_secret: tiktokClientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });
  if (codeVerifier) body.set("code_verifier", codeVerifier);

  const data = await tiktokFetch<TokenResponse>(`${OPEN_API}/v2/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  return parseTokenResponse(data);
}

export async function refreshTikTokToken(refreshToken: string): Promise<TikTokTokens> {
  const data = await tiktokFetch<TokenResponse>(`${OPEN_API}/v2/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: tiktokClientKey,
      client_secret: tiktokClientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }).toString(),
  });

  return parseTokenResponse(data);
}

export interface TikTokProfile {
  openId: string;
  username: string | null;
  avatarUrl: string | null;
}

export async function fetchTikTokProfile(accessToken: string): Promise<TikTokProfile> {
  const params = new URLSearchParams({
    fields: "open_id,display_name,avatar_url",
  });

  try {
    const data = await tiktokFetch<{
      data?: { user?: { open_id?: string; display_name?: string; avatar_url?: string } };
    }>(`${OPEN_API}/v2/user/info/?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    const user = data.data?.user;
    const handle = user?.display_name;

    return {
      openId: user?.open_id ?? "",
      username: handle ? (handle.startsWith("@") ? handle : `@${handle}`) : null,
      avatarUrl: user?.avatar_url ?? null,
    };
  } catch (error) {
    console.warn("[tiktok] user.info.basic skipped", error);
    return { openId: "", username: "TikTok", avatarUrl: null };
  }
}

type PrivacyLevel =
  | "PUBLIC_TO_EVERYONE"
  | "MUTUAL_FOLLOW_FRIENDS"
  | "FOLLOWER_OF_CREATOR"
  | "SELF_ONLY";

const PRIVACY_PREFERENCE: PrivacyLevel[] = [
  "PUBLIC_TO_EVERYONE",
  "FOLLOWER_OF_CREATOR",
  "MUTUAL_FOLLOW_FRIENDS",
  "SELF_ONLY",
];

interface CreatorInfo {
  privacy_level_options?: string[];
}

async function queryCreatorInfo(accessToken: string): Promise<CreatorInfo> {
  const data = await tiktokFetch<{ data?: CreatorInfo }>(
    `${OPEN_API}/v2/post/publish/creator_info/query/`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: "{}",
    }
  );

  return data.data ?? {};
}

function pickPrivacyLevel(options: string[] | undefined): PrivacyLevel {
  const allowed = new Set(options ?? []);

  for (const level of PRIVACY_PREFERENCE) {
    if (allowed.has(level)) return level;
  }

  // Непроверенное приложение обычно отдаёт только SELF_ONLY.
  return "SELF_ONLY";
}

export interface TikTokPublishInput {
  accessToken: string;
  mediaUrl: string;
  mediaType: SocialMediaType;
  caption: string;
}

export interface TikTokPublishResult {
  id: string;
  permalink: string | null;
}

async function initPublish(
  path: string,
  accessToken: string,
  body: Record<string, unknown>
): Promise<string> {
  const data = await tiktokFetch<{ data?: { publish_id?: string } }>(
    `${OPEN_API}${path}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify(body),
    }
  );

  const publishId = data.data?.publish_id;
  if (!publishId) {
    throw new Error("TikTok не вернула publish_id");
  }

  return publishId;
}

export async function publishToTikTok(input: TikTokPublishInput): Promise<TikTokPublishResult> {
  const creator = await queryCreatorInfo(input.accessToken);
  const privacyLevel = pickPrivacyLevel(creator.privacy_level_options);

  const publishId =
    input.mediaType === "video"
      ? await initPublish("/v2/post/publish/video/init/", input.accessToken, {
          post_info: {
            title: input.caption,
            privacy_level: privacyLevel,
            brand_content_toggle: false,
            brand_organic_toggle: true,
            is_aigc: true,
          },
          source_info: {
            source: "PULL_FROM_URL",
            video_url: input.mediaUrl,
          },
        })
      : await initPublish("/v2/post/publish/content/init/", input.accessToken, {
          post_info: {
            title: input.caption,
            description: input.caption,
            privacy_level: privacyLevel,
            brand_content_toggle: false,
            brand_organic_toggle: true,
          },
          source_info: {
            source: "PULL_FROM_URL",
            photo_cover_index: 0,
            photo_images: [input.mediaUrl],
          },
          post_mode: "DIRECT_POST",
          media_type: "PHOTO",
        });

  return {
    id: publishId,
    permalink: privacyLevel === "SELF_ONLY" ? null : "https://www.tiktok.com/",
  };
}
