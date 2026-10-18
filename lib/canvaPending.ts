import { NextResponse } from "next/server";
import { canvaClientSecret, type CanvaTokens } from "./canva";
import { decryptToken, encryptToken } from "./tokenCrypto";

const COOKIE = "flonex_canva_oauth";
const LABEL = "flonex:canva-pending:v1";
const TTL_MS = 10 * 60 * 1000;

export interface PendingCanvaConnect {
  userId: string;
  displayName: string | null;
  tokens: CanvaTokens;
}

interface PendingPayload {
  userId: string;
  displayName: string | null;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scope: string;
  exp: number;
}

function cookieSecret(): string {
  return canvaClientSecret || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
}

export function attachPendingCanvaCookie(response: NextResponse, pending: PendingCanvaConnect, secure: boolean): NextResponse {
  const secret = cookieSecret();
  if (!secret) return response;

  const payload: PendingPayload = {
    userId: pending.userId,
    displayName: pending.displayName,
    accessToken: pending.tokens.accessToken,
    refreshToken: pending.tokens.refreshToken,
    expiresAt: pending.tokens.expiresAt.getTime(),
    scope: pending.tokens.scope,
    exp: Date.now() + TTL_MS,
  };

  response.cookies.set(COOKIE, encryptToken(JSON.stringify(payload), secret, LABEL), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: TTL_MS / 1000,
  });
  return response;
}

export function clearPendingCanvaCookie(response: NextResponse): NextResponse {
  response.cookies.set(COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}

function readCookieValue(request: Request): string | null {
  const fromNext = (request as { cookies?: { get?: (name: string) => { value: string } | undefined } }).cookies?.get?.(COOKIE)?.value;
  if (fromNext) return fromNext;

  const raw = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  return raw ? decodeURIComponent(raw) : null;
}

export function readPendingCanvaCookie(request: Request): PendingCanvaConnect | null {
  const raw = readCookieValue(request);
  if (!raw) return null;

  const secret = cookieSecret();
  if (!secret) return null;

  try {
    const payload = JSON.parse(decryptToken(raw, secret, LABEL)) as PendingPayload;
    if (typeof payload.exp !== "number" || Date.now() > payload.exp) return null;
    if (!payload.userId || !payload.accessToken || !payload.refreshToken) return null;
    return {
      userId: payload.userId,
      displayName: payload.displayName ?? null,
      tokens: {
        accessToken: payload.accessToken,
        refreshToken: payload.refreshToken,
        expiresAt: new Date(payload.expiresAt),
        scope: payload.scope ?? "",
      },
    };
  } catch {
    return null;
  }
}
