import type { SocialMediaType } from "./social";

/**
 * Meta Graph API: один вход через Facebook Login for Business даёт и страницы
 * Facebook, и привязанные к ним профессиональные аккаунты Instagram. В Instagram
 * публикуем токеном связанной страницы — это вариант «Instagram API with
 * Facebook Login», поэтому отдельный вход в Instagram не нужен.
 *
 * Версия зафиксирована осознанно: Meta ломает совместимость между версиями и
 * выключает старые примерно через два года, так что апгрейд — отдельная задача.
 */
export const META_GRAPH_VERSION = "v26.0";
/** @deprecated Use META_GRAPH_VERSION */
export const GRAPH_VERSION = META_GRAPH_VERSION;

const GRAPH_URL = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

export const metaClientId = process.env.META_CLIENT_ID?.trim() || "";
export const metaClientSecret = process.env.META_CLIENT_SECRET?.trim() || "";
export const isMetaConfigured = Boolean(metaClientId && metaClientSecret);

export function metaAppAccessToken(): string {
  return `${metaClientId}|${metaClientSecret}`;
}

/**
 * `publish_video` больше нельзя ставить в Facebook Login: Meta считает его
 * невалидным scope и показывает Invalid Scopes разработчику. Видео на Page
 * публикуются с `pages_manage_posts` через `/{page-id}/videos`.
 * `business_management` нужен, чтобы найти страницы через Business Manager
 * и granular scopes нового диалога Login for Business.
 */
export const META_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "instagram_basic",
  "instagram_content_publish",
  "business_management",
] as const;

export const META_REQUIRED_PAGE_SCOPES = ["pages_show_list"] as const;

/** Путь callback-а. Ровно этот адрес должен быть в Valid OAuth Redirect URIs. */
export const META_CALLBACK_PATH = "/api/social/oauth/meta/callback";

function isLocalOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname.endsWith(".local")
    );
  } catch {
    return true;
  }
}

function originFromHeaders(headers?: Headers): string {
  if (!headers) return "";
  const host = (headers.get("x-forwarded-host") || headers.get("host") || "")
    .split(",")[0]
    .trim();
  if (!host) return "";
  const proto = (
    headers.get("x-forwarded-proto") || (isLocalOrigin(`http://${host}`) ? "http" : "https")
  )
    .split(",")[0]
    .trim();
  return `${proto}://${host}`;
}

/**
 * Для OAuth нельзя отдавать localhost, если запрос уже с публичного HTTPS:
 * иначе TikTok/Meta показывают `client_key` / mismatch, хотя сломан redirect_uri.
 * Публичный `NEXT_PUBLIC_APP_URL` важнее preview-хоста Vercel.
 */
function vercelProductionOrigin(): string {
  const host = (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return host ? `https://${host}` : "";
}

export function appOrigin(requestUrl: string, headers?: Headers): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") || "";
  const forwarded = originFromHeaders(headers);
  const vercelProd = vercelProductionOrigin();
  let fromRequest = "";
  try {
    fromRequest = new URL(requestUrl).origin;
  } catch {
    fromRequest = "";
  }

  const ranked = [configured, vercelProd, forwarded, fromRequest].filter(Boolean);
  const publicHttps = ranked.find((origin) => origin.startsWith("https://") && !isLocalOrigin(origin));
  if (publicHttps) return publicHttps.replace(/\/+$/, "");

  return (ranked[0] || "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Meta сверяет `redirect_uri` посимвольно и на диалоге входа, и при обмене
 * `code` на токен, поэтому адрес всегда считается этой функцией.
 */
export function metaRedirectUri(requestUrl: string, headers?: Headers): string {
  return `${appOrigin(requestUrl, headers)}${META_CALLBACK_PATH}`;
}

interface GraphErrorBody {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    error_user_msg?: string;
    fbtrace_id?: string;
  };
}

export class MetaGraphError extends Error {
  readonly status: number;
  readonly code?: number;
  readonly type?: string;
  readonly fbtraceId?: string;

  constructor(status: number, body: unknown) {
    const error = (body as GraphErrorBody | null)?.error;
    const message = error?.error_user_msg || error?.message || `Graph API responded with ${status}`;
    const parts = [
      message,
      error?.code != null ? `code ${error.code}` : null,
      error?.type ? `type ${error.type}` : null,
      error?.fbtrace_id ? `fbtrace_id ${error.fbtrace_id}` : null,
    ].filter(Boolean);
    super(parts.join(" · "));
    this.name = "MetaGraphError";
    this.status = status;
    this.code = error?.code;
    this.type = error?.type;
    this.fbtraceId = error?.fbtrace_id;
  }
}

function graphUrl(path: string, params: Record<string, string> = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  const normalized = path.replace(/^\//, "");
  return `${GRAPH_URL}/${normalized}${query ? `?${query}` : ""}`;
}

export function redactSecrets(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .replace(/([?&](access_token|input_token|fb_exchange_token|client_secret)=)[^&]+/gi, "$1[redacted]")
      .replace(/EAA[A-Za-z0-9]+/g, "[redacted]");
  }
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = /token|secret|authorization/i.test(key) ? "[redacted]" : redactSecrets(item);
    }
    return out;
  }
  return value;
}

async function graphRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store" });
  const body: unknown = await res.json().catch(() => null);
  const graphError = (body as GraphErrorBody | null)?.error;

  if (!res.ok || graphError) {
    throw new MetaGraphError(res.status, body);
  }

  return body as T;
}

/** GET helper: checks res.ok and Meta's `error` object. Never log the token. */
export async function graphFetch<T>(
  path: string,
  token?: string | null,
  params: Record<string, string> = {}
): Promise<T> {
  return graphRequest<T>(
    graphUrl(path, token ? { ...params, access_token: token } : params)
  );
}

function graphPost<T>(path: string, params: Record<string, string>): Promise<T> {
  return graphRequest<T>(graphUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
}

export function buildMetaAuthorizeUrl(redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: metaClientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: META_SCOPES.join(","),
    state,
    auth_type: "rerequest",
  });

  return `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  expires_in?: number;
  token_type?: string;
}

export interface MetaUserToken {
  accessToken: string;
  expiresIn: number | null;
}

export async function exchangeCodeForToken(
  code: string,
  redirectUri: string
): Promise<MetaUserToken> {
  const data = await graphFetch<TokenResponse>("oauth/access_token", null, {
    client_id: metaClientId,
    client_secret: metaClientSecret,
    redirect_uri: redirectUri,
    code,
  });

  return { accessToken: data.access_token, expiresIn: data.expires_in ?? null };
}

/**
 * Токен из `code` живёт около часа. Долгий пользовательский токен (~60 дней)
 * нужен, чтобы полученные из него токены страниц не истекали.
 */
export async function exchangeForLongLivedToken(
  shortLivedToken: string
): Promise<MetaUserToken> {
  const data = await graphFetch<TokenResponse>("oauth/access_token", null, {
    grant_type: "fb_exchange_token",
    client_id: metaClientId,
    client_secret: metaClientSecret,
    fb_exchange_token: shortLivedToken,
  });

  return { accessToken: data.access_token, expiresIn: data.expires_in ?? null };
}

export interface MetaInstagramAccount {
  id: string;
  username: string | null;
  avatarUrl: string | null;
}

export interface MetaPage {
  id: string;
  name: string;
  /** Токен страницы: именно им публикуются и посты страницы, и Instagram. */
  accessToken: string;
  instagram: MetaInstagramAccount | null;
}

interface RawPage {
  id?: string;
  name?: string;
  access_token?: string;
  tasks?: string[];
  instagram_business_account?: {
    id?: string;
    username?: string;
    profile_picture_url?: string;
  };
}

export interface GraphPermission {
  permission: string;
  status: "granted" | "declined" | "expired";
}

export interface GraphPermissionsResponse {
  data?: GraphPermission[];
}

export interface GraphGranularScope {
  scope?: string;
  target_ids?: string[];
}

export interface GraphDebugTokenData {
  app_id?: string;
  type?: string;
  is_valid?: boolean;
  scopes?: string[];
  granular_scopes?: GraphGranularScope[];
  expires_at?: number;
  user_id?: string;
}

export interface GraphDebugTokenResponse {
  data?: GraphDebugTokenData;
}

interface GraphPaging {
  next?: string;
  previous?: string;
}

interface GraphPaged<T> {
  data?: T[];
  paging?: GraphPaging;
}

export interface GraphBusiness {
  id?: string;
  name?: string;
}

export interface MetaPageDiscovery {
  pages: MetaPage[];
  granted: string[];
  declined: string[];
  missingRequired: string[];
  scopes: string[];
  granularPageIds: string[];
  raw: {
    accounts: unknown;
    permissions: unknown;
    debugToken: unknown;
    businesses: unknown;
  };
}

const PAGE_FIELDS =
  "id,name,access_token,tasks,instagram_business_account{id,username,profile_picture_url}";

function toMetaPage(page: RawPage): MetaPage | null {
  if (!page.id || !page.access_token) return null;
  const instagram = page.instagram_business_account;
  return {
    id: page.id,
    name: page.name?.trim() || page.id,
    accessToken: page.access_token,
    instagram: instagram?.id
      ? {
          id: instagram.id,
          username: instagram.username ? `@${instagram.username}` : null,
          avatarUrl: instagram.profile_picture_url ?? null,
        }
      : null,
  };
}

function mergePages(target: Map<string, MetaPage>, incoming: RawPage[]): void {
  for (const raw of incoming) {
    const page = toMetaPage(raw);
    if (page) target.set(page.id, page);
  }
}

async function collectPaged<T>(
  path: string,
  token: string,
  params: Record<string, string>
): Promise<{ items: T[]; pages: unknown[] }> {
  const items: T[] = [];
  const pages: unknown[] = [];
  let nextUrl: string | null = graphUrl(path, { ...params, access_token: token });

  while (nextUrl) {
    const body: GraphPaged<T> = await graphRequest<GraphPaged<T>>(nextUrl);
    pages.push(redactSecrets(body));
    items.push(...(body.data ?? []));
    nextUrl = body.paging?.next ?? null;
  }

  return { items, pages };
}

export async function fetchGrantedPermissions(userToken: string): Promise<{
  granted: string[];
  declined: string[];
  raw: GraphPermissionsResponse;
}> {
  const raw = await graphFetch<GraphPermissionsResponse>("me/permissions", userToken);
  const granted: string[] = [];
  const declined: string[] = [];
  for (const row of raw.data ?? []) {
    if (row.status === "granted") granted.push(row.permission);
    else declined.push(row.permission);
  }
  return { granted, declined, raw };
}

export async function debugUserToken(userToken: string): Promise<GraphDebugTokenResponse> {
  return graphFetch<GraphDebugTokenResponse>("debug_token", metaAppAccessToken(), {
    input_token: userToken,
  });
}

function pageIdsFromGranularScopes(debug: GraphDebugTokenResponse): string[] {
  const ids = new Set<string>();
  for (const entry of debug.data?.granular_scopes ?? []) {
    for (const id of entry.target_ids ?? []) {
      if (id) ids.add(id);
    }
  }
  return [...ids];
}

async function fetchPagesFromBusinesses(userToken: string): Promise<{
  pages: RawPage[];
  raw: unknown;
}> {
  const businesses = await collectPaged<GraphBusiness>("me/businesses", userToken, {
    fields: "id,name",
    limit: "100",
  });
  const pages: RawPage[] = [];

  for (const business of businesses.items) {
    if (!business.id) continue;
    const [owned, client] = await Promise.all([
      collectPaged<RawPage>(`${business.id}/owned_pages`, userToken, {
        fields: PAGE_FIELDS,
        limit: "100",
      }).catch((error) => {
        console.warn("[meta] owned_pages", business.id, redactSecrets(String(error)));
        return { items: [] as RawPage[], pages: [] };
      }),
      collectPaged<RawPage>(`${business.id}/client_pages`, userToken, {
        fields: PAGE_FIELDS,
        limit: "100",
      }).catch((error) => {
        console.warn("[meta] client_pages", business.id, redactSecrets(String(error)));
        return { items: [] as RawPage[], pages: [] };
      }),
    ]);
    pages.push(...owned.items, ...client.items);
  }

  return {
    pages,
    raw: { businesses: businesses.pages, count: pages.length },
  };
}

async function fetchPagesByIds(userToken: string, pageIds: string[]): Promise<RawPage[]> {
  const unique = [...new Set(pageIds.filter(Boolean))];
  const pages: RawPage[] = [];

  for (const pageId of unique) {
    try {
      pages.push(await graphFetch<RawPage>(pageId, userToken, { fields: PAGE_FIELDS }));
    } catch (error) {
      console.warn("[meta] page lookup", pageId, redactSecrets(String(error)));
    }
  }

  return pages;
}

/**
 * Новый Login for Business часто отдаёт пустой `/me/accounts`, хотя страницу
 * уже выбрали: доступ лежит в granular_scopes / Business Manager.
 */
export async function discoverManagedPages(userToken: string): Promise<MetaPageDiscovery> {
  const found = new Map<string, MetaPage>();
  let accountsRaw: unknown = null;
  let permissionsRaw: unknown = null;
  let debugRaw: unknown = null;
  let businessesRaw: unknown = null;
  let granted: string[] = [];
  let declined: string[] = [];
  let scopes: string[] = [];
  let granularPageIds: string[] = [];

  const permissions = await fetchGrantedPermissions(userToken);
  granted = permissions.granted;
  declined = permissions.declined;
  permissionsRaw = redactSecrets(permissions.raw);
  console.info("[meta] permissions granted", granted, "declined", declined);

  const debug = await debugUserToken(userToken);
  debugRaw = redactSecrets(debug);
  scopes = debug.data?.scopes ?? [];
  granularPageIds = pageIdsFromGranularScopes(debug);
  console.info("[meta] debug_token scopes", scopes, "granular_page_ids", granularPageIds);

  try {
    const accounts = await collectPaged<RawPage>("me/accounts", userToken, {
      fields: PAGE_FIELDS,
      limit: "100",
    });
    accountsRaw = accounts.pages;
    mergePages(found, accounts.items);
  } catch (error) {
    accountsRaw = { error: redactSecrets(String(error)) };
    console.warn("[meta] me/accounts", redactSecrets(String(error)));
  }

  if (found.size === 0) {
    try {
      const fromBusinesses = await fetchPagesFromBusinesses(userToken);
      businessesRaw = fromBusinesses.raw;
      mergePages(found, fromBusinesses.pages);
    } catch (error) {
      businessesRaw = { error: redactSecrets(String(error)) };
      console.warn("[meta] businesses fallback", redactSecrets(String(error)));
    }

    if (granularPageIds.length > 0) {
      mergePages(found, await fetchPagesByIds(userToken, granularPageIds));
    }
  }

  const missingRequired = META_REQUIRED_PAGE_SCOPES.filter((scope) => !granted.includes(scope));

  return {
    pages: [...found.values()],
    granted,
    declined,
    missingRequired,
    scopes,
    granularPageIds,
    raw: {
      accounts: accountsRaw,
      permissions: permissionsRaw,
      debugToken: debugRaw,
      businesses: businessesRaw,
    },
  };
}

export async function listManagedPages(userToken: string): Promise<MetaPage[]> {
  return (await discoverManagedPages(userToken)).pages;
}

export interface PublishInput {
  accountId: string;
  accessToken: string;
  mediaUrl: string;
  mediaType: SocialMediaType;
  caption: string;
  /** `null` — публикуем сразу. */
  scheduledAt: Date | null;
}

export interface PublishResult {
  id: string;
  permalink: string | null;
}

/** Facebook принимает отложенную публикацию только в этом окне. */
export const FACEBOOK_SCHEDULE_MIN_MS = 10 * 60 * 1000;
export const FACEBOOK_SCHEDULE_MAX_MS = 30 * 24 * 60 * 60 * 1000;

function scheduleParams(scheduledAt: Date): Record<string, string> {
  return {
    published: "false",
    unpublished_content_type: "SCHEDULED",
    scheduled_publish_time: String(Math.floor(scheduledAt.getTime() / 1000)),
  };
}

/** Permalink — приятный бонус, поэтому его отсутствие не роняет публикацию. */
async function fetchPermalink(
  objectId: string,
  accessToken: string,
  field: "permalink" | "permalink_url"
): Promise<string | null> {
  try {
    const data = await graphFetch<Record<string, string>>(objectId, accessToken, {
      fields: field,
    });
    const value = data[field];

    if (!value) return null;

    return value.startsWith("/") ? `https://www.facebook.com${value}` : value;
  } catch {
    return null;
  }
}

export async function publishToFacebookPage(
  input: PublishInput
): Promise<PublishResult> {
  const { accountId, accessToken, mediaUrl, mediaType, caption, scheduledAt } = input;

  const isVideo = mediaType === "video";
  const params: Record<string, string> = {
    access_token: accessToken,
    ...(isVideo
      ? { file_url: mediaUrl, description: caption }
      : { url: mediaUrl, message: caption }),
    ...(scheduledAt ? scheduleParams(scheduledAt) : {}),
  };

  const created = await graphPost<{ id?: string; post_id?: string }>(
    `${accountId}/${isVideo ? "videos" : "photos"}`,
    params
  );

  const postId = created.post_id || created.id;

  if (!postId) {
    throw new Error("Facebook did not return a post id");
  }

  return {
    id: postId,
    // У отложенного поста ссылки ещё нет — он не опубликован.
    permalink: scheduledAt
      ? null
      : await fetchPermalink(postId, accessToken, "permalink_url"),
  };
}

type ContainerStatus = "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED";

/**
 * Видео Instagram обрабатывает асинхронно: публиковать контейнер можно только
 * после `FINISHED`. Держимся в пределах таймаута serverless-функции, поэтому
 * ждём меньше рекомендованных Meta пяти минут.
 */
async function waitForContainer(
  containerId: string,
  accessToken: string,
  timeoutMs = 40_000
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const data = await graphFetch<{ status_code?: ContainerStatus }>(containerId, accessToken, {
      fields: "status_code",
    });
    const status = data.status_code;

    if (status === "FINISHED" || status === "PUBLISHED") return;

    if (status === "ERROR" || status === "EXPIRED") {
      throw new Error(`Instagram could not process the video (${status})`);
    }

    if (Date.now() >= deadline) {
      throw new Error(
        "Instagram is still processing the video — try publishing again in a minute"
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

/**
 * Публикация в Instagram двухшаговая: контейнер, затем `media_publish`.
 * Отложенной публикации в API нет вовсе — вызов всегда постит сразу.
 */
export async function publishToInstagram(input: PublishInput): Promise<PublishResult> {
  const { accountId, accessToken, mediaUrl, mediaType, caption } = input;
  const isVideo = mediaType === "video";

  const container = await graphPost<{ id?: string }>(`${accountId}/media`, {
    access_token: accessToken,
    caption,
    ...(isVideo
      ? { media_type: "REELS", video_url: mediaUrl }
      : { image_url: mediaUrl }),
  });

  if (!container.id) {
    throw new Error("Instagram did not return a container id");
  }

  if (isVideo) {
    await waitForContainer(container.id, accessToken);
  }

  const published = await graphPost<{ id?: string }>(`${accountId}/media_publish`, {
    creation_id: container.id,
    access_token: accessToken,
  });

  if (!published.id) {
    throw new Error("Instagram did not return a media id");
  }

  return {
    id: published.id,
    permalink: await fetchPermalink(published.id, accessToken, "permalink"),
  };
}
