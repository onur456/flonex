import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CANVA_NOT_CONFIGURED, CanvaApiError, isCanvaConfigured } from "./canva";
import { appOrigin } from "./meta";
import { getSupabaseAdmin } from "./supabaseAdmin";
import { getRequestAuth } from "./supabaseRequest";

export interface CanvaRouteContext {
  userId: string;
  admin: SupabaseClient;
}

/** Общая проверка для роутов Canva: пользователь вошёл, Canva и service_role настроены. */
export async function requireCanvaContext(request: Request): Promise<CanvaRouteContext | NextResponse> {
  const auth = await getRequestAuth(request);
  if (!auth) {
    return NextResponse.json({ error: "Войдите в аккаунт, чтобы работать с Canva" }, { status: 401 });
  }
  if (!isCanvaConfigured) {
    return NextResponse.json({ error: CANVA_NOT_CONFIGURED }, { status: 500 });
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: "На сервере нет SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 });
  }
  return { userId: auth.userId, admin };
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
  const target = new URL("/", appOrigin(requestUrl));
  target.searchParams.set("view", "banner-studio");
  for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
  return NextResponse.redirect(target);
}
