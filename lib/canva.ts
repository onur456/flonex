import { createHash, createHmac, createPublicKey, verify, type JsonWebKey } from "node:crypto";
import { appOrigin } from "./meta";

/**
 * Canva Connect REST API: OAuth 2.0 Authorization Code + PKCE (S256).
 * Обмен кода и refresh идут только с сервера (Basic auth client_id:secret),
 * refresh-токен одноразовый, access-токен живёт около 4 часов.
 */
const API_URL = "https://api.canva.com/rest/v1";
const AUTHORIZE_URL = "https://www.canva.com/api/oauth/authorize";
const KEYS_URL = `${API_URL}/connect/keys`;

export const canvaClientId = process.env.CANVA_CLIENT_ID?.trim() || "";
export const canvaClientSecret =
  process.env.CANVA_CLIENT_SECRET?.trim() || process.env.CANVA_SECRET?.trim() || "";
export const isCanvaConfigured = Boolean(canvaClientId && canvaClientSecret);

export const CANVA_NOT_CONFIGURED = "Canva не настроена: нужны CANVA_CLIENT_ID и CANVA_CLIENT_SECRET";

/** Каждый scope должен быть включён в Developer Portal, иначе authorize вернёт invalid_scope. */
export const CANVA_SCOPES = [
  "asset:read",
  "asset:write",
  "design:content:read",
  "design:content:write",
  "design:meta:read",
  "profile:read",
];

export const CANVA_CALLBACK_PATH = "/api/canva/oauth/callback";
export const CANVA_RETURN_PATH = "/api/canva/return";

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

/**
 * Публичный origin запроса важнее `NEXT_PUBLIC_APP_URL`: на Vercel в env часто
 * остаётся localhost, и тогда OAuth уводит живой сайт на 127.0.0.1.
 * Canva не принимает `localhost` — локально подставляем 127.0.0.1.
 */
export function canvaOrigin(requestUrl: string): string {
  const request = new URL(requestUrl);
  if (!isLoopbackHost(request.hostname)) return request.origin;

  const origin = new URL(appOrigin(requestUrl));
  if (origin.hostname === "localhost") origin.hostname = "127.0.0.1";
  return origin.origin;
}

/** Куда вернуть пользователя после OAuth: живой домен или localhost из env. */
export function studioOrigin(requestUrl: string): string {
  const request = new URL(requestUrl);
  if (!isLoopbackHost(request.hostname)) return request.origin;
  return appOrigin(requestUrl);
}

export function canvaRedirectUri(requestUrl: string): string {
  return process.env.CANVA_REDIRECT_URI?.trim() || `${canvaOrigin(requestUrl)}${CANVA_CALLBACK_PATH}`;
}

export function canvaReturnUrl(requestUrl: string): string {
  return `${canvaOrigin(requestUrl)}${CANVA_RETURN_PATH}`;
}

/**
 * `code_verifier` выводится из подписанного state секретом приложения: браузер
 * видит только state и challenge, а сервер восстанавливает verifier в callback
 * без отдельного хранилища.
 */
export function canvaCodeVerifier(state: string): string {
  return createHmac("sha256", `flonex:canva-pkce:v1:${canvaClientSecret}`).update(state).digest("base64url");
}

export function buildCanvaAuthorizeUrl(redirectUri: string, state: string): string {
  const challenge = createHash("sha256").update(canvaCodeVerifier(state)).digest("base64url");
  const params = new URLSearchParams({
    code_challenge: challenge,
    code_challenge_method: "s256",
    scope: CANVA_SCOPES.join(" "),
    response_type: "code",
    client_id: canvaClientId,
    state,
    redirect_uri: redirectUri,
  });

  return `${AUTHORIZE_URL}?${params.toString()}`;
}

/**
 * Обычная страница входа Canva. Google-логин прямо с `/api/oauth/authorize`
 * часто заканчивается белым экраном: Canva теряет OAuth-сессию после SSO.
 * Сначала вход здесь, потом authorize — остаётся только кнопка Allow.
 */
export const CANVA_LOGIN_URL = "https://www.canva.com/login";

export class CanvaApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "CanvaApiError";
    this.status = status;
    this.code = code;
  }
}

interface CanvaErrorBody {
  code?: string;
  message?: string;
}

async function parseResponse<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as (T & CanvaErrorBody) | null;
  if (!res.ok) {
    throw new CanvaApiError(body?.message || `Canva ответила ${res.status}`, res.status, body?.code ?? null);
  }
  return body as T;
}

function basicAuth(): string {
  return `Basic ${Buffer.from(`${canvaClientId}:${canvaClientSecret}`).toString("base64")}`;
}

export interface CanvaTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  scope: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  scope?: string;
}

async function requestToken(params: Record<string, string>): Promise<CanvaTokens> {
  const res = await fetch(`${API_URL}/oauth/token`, {
    method: "POST",
    headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
    cache: "no-store",
  });
  const data = await parseResponse<TokenResponse>(res);

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + data.expires_in * 1000),
    scope: data.scope ?? "",
  };
}

export function exchangeCanvaCode(code: string, state: string, redirectUri: string): Promise<CanvaTokens> {
  return requestToken({
    grant_type: "authorization_code",
    code,
    code_verifier: canvaCodeVerifier(state),
    redirect_uri: redirectUri,
  });
}

export function refreshCanvaToken(refreshToken: string): Promise<CanvaTokens> {
  return requestToken({ grant_type: "refresh_token", refresh_token: refreshToken });
}

/** Отзыв refresh-токена отзывает и согласие пользователя целиком. */
export async function revokeCanvaToken(token: string): Promise<void> {
  const res = await fetch(`${API_URL}/oauth/revoke`, {
    method: "POST",
    headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }).toString(),
    cache: "no-store",
  });
  await parseResponse<unknown>(res);
}

function canvaFetch<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...init?.headers, Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  }).then((res) => parseResponse<T>(res));
}

type JobStatus = "in_progress" | "success" | "failed";

interface JobError {
  code?: string;
  message?: string;
}

const POLL_INTERVAL_MS = 1000;
const POLL_TIMEOUT_MS = 45_000;

/** Асинхронные задачи Canva (загрузка, экспорт) опрашиваем до success/failed. */
async function pollJob<J extends { status: JobStatus; error?: JobError }>(
  initial: J,
  fetchJob: () => Promise<J>,
  label: string
): Promise<J> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  let job = initial;

  while (job.status === "in_progress") {
    if (Date.now() > deadline) {
      throw new CanvaApiError(`Canva не завершила ${label} за ${POLL_TIMEOUT_MS / 1000} с`, 504);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    job = await fetchJob();
  }

  if (job.status === "failed") {
    throw new CanvaApiError(job.error?.message || `Canva: ${label} не удалась`, 502, job.error?.code ?? null);
  }
  return job;
}

export async function fetchCanvaProfile(accessToken: string): Promise<{ displayName: string | null }> {
  const data = await canvaFetch<{ profile?: { display_name?: string } }>(accessToken, "/users/me/profile");
  return { displayName: data.profile?.display_name?.trim() || null };
}

interface AssetUploadJob {
  id: string;
  status: JobStatus;
  error?: JobError;
  asset?: { id: string };
}

/** Загружает картинку в библиотеку пользователя в Canva и возвращает id ассета. */
export async function uploadCanvaAsset(accessToken: string, bytes: ArrayBuffer, name: string): Promise<string> {
  const nameBase64 = Buffer.from(Array.from(name).slice(0, 50).join("") || "FLONEX image").toString("base64");
  const { job } = await canvaFetch<{ job: AssetUploadJob }>(accessToken, "/asset-uploads", {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "Asset-Upload-Metadata": JSON.stringify({ name_base64: nameBase64 }),
    },
    body: bytes,
  });

  const done = await pollJob(
    job,
    async () => (await canvaFetch<{ job: AssetUploadJob }>(accessToken, `/asset-uploads/${job.id}`)).job,
    "загрузку изображения"
  );
  if (!done.asset?.id) throw new CanvaApiError("Canva не вернула id ассета", 502);
  return done.asset.id;
}

export const CANVA_DESIGN_LIMITS = { min: 40, max: 8000, maxArea: 25_000_000 } as const;

export function isValidCanvaDesignSize(width: number, height: number): boolean {
  const { min, max, maxArea } = CANVA_DESIGN_LIMITS;
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= min &&
    height >= min &&
    width <= max &&
    height <= max &&
    width * height <= maxArea
  );
}

export interface CanvaDesign {
  id: string;
  title: string | null;
  editUrl: string;
  viewUrl: string | null;
}

interface DesignResponse {
  design: {
    id: string;
    title?: string;
    urls?: { edit_url?: string; view_url?: string };
  };
}

export async function createCanvaDesign(
  accessToken: string,
  input: { assetId: string; title: string; width: number; height: number }
): Promise<CanvaDesign> {
  const { design } = await canvaFetch<DesignResponse>(accessToken, "/designs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "type_and_asset",
      design_type: { type: "custom", width: input.width, height: input.height },
      asset_id: input.assetId,
      title: input.title,
    }),
  });

  if (!design.urls?.edit_url) throw new CanvaApiError("Canva не вернула ссылку на редактор", 502);
  return {
    id: design.id,
    title: design.title ?? null,
    editUrl: design.urls.edit_url,
    viewUrl: design.urls.view_url ?? null,
  };
}

export async function fetchCanvaDesignTitle(accessToken: string, designId: string): Promise<string | null> {
  const { design } = await canvaFetch<DesignResponse>(accessToken, `/designs/${encodeURIComponent(designId)}`);
  return design.title?.trim() || null;
}

/** `correlation_state` Canva вернёт в return navigation; лимит — 50 URL-safe символов. */
export function withCorrelationState(editUrl: string, state: string): string {
  const url = new URL(editUrl);
  url.searchParams.set("correlation_state", state.slice(0, 50));
  return url.toString();
}

interface ExportJob {
  id: string;
  status: JobStatus;
  error?: JobError;
  urls?: string[];
}

/** PNG первой страницы дизайна. Ссылка на скачивание живёт 24 часа. */
export async function exportCanvaDesignPng(accessToken: string, designId: string): Promise<string> {
  const { job } = await canvaFetch<{ job: ExportJob }>(accessToken, "/exports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ design_id: designId, format: { type: "png", pages: [1] } }),
  });

  const done = await pollJob(
    job,
    async () => (await canvaFetch<{ job: ExportJob }>(accessToken, `/exports/${job.id}`)).job,
    "экспорт дизайна"
  );
  const url = done.urls?.[0];
  if (!url) throw new CanvaApiError("Canva не вернула ссылку на экспорт", 502);
  return url;
}

export interface CanvaReturnClaims {
  designId: string;
  correlationState: string | null;
  canvaUserId: string | null;
}

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface ReturnJwtPayload {
  aud?: string | string[];
  exp?: number;
  sub?: string;
  type?: string;
  design_id?: string;
  correlation_state?: string;
}

function decodeSegment<T>(segment: string): T {
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8")) as T;
}

/**
 * `correlation_jwt` из return navigation подписан ключами Canva: проверяем
 * подпись по JWKS, aud = наш client_id, type = rti и срок действия.
 */
export async function verifyCanvaReturnToken(token: string): Promise<CanvaReturnClaims> {
  const [headerPart, payloadPart, signaturePart] = token.split(".");
  if (!headerPart || !payloadPart || !signaturePart) throw new CanvaApiError("Некорректный correlation_jwt", 400);

  const header = decodeSegment<JwtHeader>(headerPart);
  const payload = decodeSegment<ReturnJwtPayload>(payloadPart);

  const { keys } = await fetch(KEYS_URL, { cache: "no-store" }).then((res) =>
    parseResponse<{ keys?: (JsonWebKey & { kid?: string })[] }>(res)
  );
  const jwk = keys?.find((key) => key.kid === header.kid);
  if (!jwk) throw new CanvaApiError("Ключ подписи Canva не найден", 401);

  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  const data = Buffer.from(`${headerPart}.${payloadPart}`);
  const signature = Buffer.from(signaturePart, "base64url");
  const valid =
    header.alg === "RS256"
      ? verify("RSA-SHA256", data, publicKey, signature)
      : header.alg === "ES256"
        ? verify("sha256", data, { key: publicKey, dsaEncoding: "ieee-p1363" }, signature)
        : false;
  if (!valid) throw new CanvaApiError("Подпись correlation_jwt не прошла проверку", 401);

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(canvaClientId)) throw new CanvaApiError("correlation_jwt выдан другому приложению", 401);
  if (payload.type !== "rti") throw new CanvaApiError("Неверный тип correlation_jwt", 401);
  if (!payload.exp || payload.exp * 1000 < Date.now()) throw new CanvaApiError("Ссылка возврата из Canva истекла", 401);
  if (!payload.design_id) throw new CanvaApiError("В correlation_jwt нет design_id", 400);

  return {
    designId: payload.design_id,
    correlationState: payload.correlation_state ?? null,
    canvaUserId: payload.sub ?? null,
  };
}

/** Id дизайнов Canva — короткие URL-safe строки вроде `DAFVztcvd9z`. */
export function isCanvaDesignId(value: string): boolean {
  return /^[A-Za-z0-9_-]{5,64}$/.test(value);
}
