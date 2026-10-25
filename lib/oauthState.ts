import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { metaClientSecret } from "./meta";

/**
 * Meta возвращает пользователя на callback обычным переходом браузера, без
 * заголовка `Authorization`, а сессия в этом проекте живёт в localStorage —
 * значит по самому запросу понять, кто вернулся, невозможно.
 *
 * Поэтому id пользователя едет в параметре `state`, подписанном HMAC на
 * серверном секрете. Подделать такой state нельзя, а короткий срок жизни не
 * даёт переиспользовать перехваченную ссылку. Заодно state выполняет свою
 * штатную роль — защиту от CSRF.
 */
const STATE_TTL_MS = 10 * 60 * 1000;

/** Метка отделяет этот ключ от других применений того же секрета. */
const SIGNING_KEY_LABEL = "flonex:oauth-state:v1";

interface StatePayload {
  u: string;
  e: number;
  n: string;
  /** PKCE verifier for TikTok desktop/localhost. */
  v?: string;
}

function signingSecret(): string {
  const secret =
    metaClientSecret ||
    process.env.TIKTOK_CLIENT_SECRET?.trim() ||
    process.env.SHOPIFY_CLIENT_SECRET?.trim() ||
    "";
  if (!secret) {
    throw new Error(
      "META_CLIENT_SECRET, TIKTOK_CLIENT_SECRET, or SHOPIFY_CLIENT_SECRET is required to sign OAuth state"
    );
  }

  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", `${SIGNING_KEY_LABEL}:${signingSecret()}`)
    .update(payload)
    .digest("base64url");
}

export function createOAuthState(userId: string, options?: { pkceVerifier?: string }): string {
  const payload: StatePayload = {
    u: userId,
    e: Date.now() + STATE_TTL_MS,
    n: randomBytes(8).toString("hex"),
    ...(options?.pkceVerifier ? { v: options.pkceVerifier } : {}),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");

  return `${encoded}.${sign(encoded)}`;
}

export function verifyOAuthStatePayload(
  state: string | null
): { userId: string; pkceVerifier?: string } | null {
  if (!state) return null;

  const [encoded, signature] = state.split(".");
  if (!encoded || !signature) return null;

  let expected: Buffer;
  try {
    expected = Buffer.from(sign(encoded));
  } catch {
    return null;
  }

  const received = Buffer.from(signature);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString()
    ) as StatePayload;

    if (typeof payload.u !== "string" || typeof payload.e !== "number") return null;
    if (Date.now() > payload.e) return null;

    return {
      userId: payload.u,
      pkceVerifier: typeof payload.v === "string" && payload.v ? payload.v : undefined,
    };
  } catch {
    return null;
  }
}

/** `null` для любого некорректного, подделанного или просроченного state. */
export function verifyOAuthState(state: string | null): string | null {
  return verifyOAuthStatePayload(state)?.userId ?? null;
}

export const META_OAUTH_COOKIE = "flonex_meta_oauth";
const META_COOKIE_LABEL = "flonex:meta-oauth-cookie:v1";

interface MetaOAuthCookiePayload {
  s: string;
  u: string;
  e: number;
}

function signLabeled(label: string, payload: string): string {
  return createHmac("sha256", `${label}:${signingSecret()}`)
    .update(payload)
    .digest("base64url");
}

/** CSRF nonce в query `state` + user id в httpOnly cookie. */
export function createMetaOAuthSession(userId: string): { state: string; cookie: string } {
  const state = randomBytes(24).toString("hex");
  const encoded = Buffer.from(
    JSON.stringify({ s: state, u: userId, e: Date.now() + STATE_TTL_MS } satisfies MetaOAuthCookiePayload)
  ).toString("base64url");

  return { state, cookie: `${encoded}.${signLabeled(META_COOKIE_LABEL, encoded)}` };
}

export function verifyMetaOAuthSession(
  cookie: string | undefined,
  state: string | null
): string | null {
  if (!cookie || !state) return null;

  const [encoded, signature] = cookie.split(".");
  if (!encoded || !signature) return null;

  let expected: Buffer;
  try {
    expected = Buffer.from(signLabeled(META_COOKIE_LABEL, encoded));
  } catch {
    return null;
  }

  const received = Buffer.from(signature);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString()
    ) as MetaOAuthCookiePayload;
    if (payload.s !== state || typeof payload.u !== "string") return null;
    if (typeof payload.e !== "number" || Date.now() > payload.e) return null;
    return payload.u;
  } catch {
    return null;
  }
}
