import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CANVA_NOT_CONFIGURED, CanvaApiError, isCanvaConfigured, studioOrigin } from "./canva";
import { getSupabaseAdmin } from "./supabaseAdmin";
import { getRequestAuth } from "./supabaseRequest";

export interface CanvaRouteContext {
  userId: string;
  admin: SupabaseClient;
}

/** Пользователь вошёл и есть service_role — без проверки ключей Canva. */
export async function requireCanvaAuth(request: Request): Promise<CanvaRouteContext | NextResponse> {
  const auth = await getRequestAuth(request);
  if (!auth) {
    return NextResponse.json({ error: "Войдите в аккаунт FLONEX, чтобы подключить Canva" }, { status: 401 });
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          "На сервере нет SUPABASE_SERVICE_ROLE_KEY. Добавьте её в Vercel → Settings → Environment Variables (как в .env.local) и сделайте Redeploy.",
      },
      { status: 500 }
    );
  }
  return { userId: auth.userId, admin };
}

/** Общая проверка для роутов Canva: пользователь вошёл, Canva и service_role настроены. */
export async function requireCanvaContext(request: Request): Promise<CanvaRouteContext | NextResponse> {
  const context = await requireCanvaAuth(request);
  if (context instanceof NextResponse) return context;
  if (!isCanvaConfigured) {
    return NextResponse.json({ error: CANVA_NOT_CONFIGURED }, { status: 500 });
  }
  return context;
}

export function canvaErrorResponse(scope: string, error: unknown): NextResponse {
  console.error(`[canva/${scope}]`, error);

  if (error instanceof CanvaApiError) {
    const status = error.code === "not_connected" ? 409 : error.status === 429 ? 429 : 502;
    return NextResponse.json({ error: error.message, code: error.code }, { status });
  }
  return NextResponse.json(
    { error: error instanceof Error ? error.message : "Запрос к Canva не удался" },
    { status: 500 }
  );
}

/** Возврат в дашборд после OAuth или редактора Canva — на основной адрес приложения. */
export function redirectToStudio(requestUrl: string, params: Record<string, string>): NextResponse {
  const target = new URL("/", studioOrigin(requestUrl));
  target.searchParams.set("view", "banner-studio");
  for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
  const href = target.toString();
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${escapeHtml(href)}"><title>Returning to FLONEX</title>
<style>html,body{margin:0;height:100%;background:#0b0f19;color:#e2e8f0;font:14px/1.5 system-ui,sans-serif;display:flex;align-items:center;justify-content:center}a{color:#c4b5fd}</style></head>
<body><p>Returning to FLONEX… <a href="${escapeHtml(href)}">Continue</a></p>
<script>location.replace(${JSON.stringify(href)})</script></body></html>`;
  return new NextResponse(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
