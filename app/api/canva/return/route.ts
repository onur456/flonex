import type { NextRequest } from "next/server";
import { isCanvaConfigured, verifyCanvaReturnToken } from "@/lib/canva";
import { redirectToStudio } from "@/lib/canvaRoute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Return navigation: кнопка возврата в редакторе Canva ведёт сюда с
 * `correlation_jwt`. После проверки подписи отправляем пользователя в студию,
 * а импорт дизайна запускает уже клиент от имени вошедшего пользователя.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("correlation_jwt");
  if (!token || !isCanvaConfigured) {
    return redirectToStudio(request.url, { canva: "error", message: "Canva не передала данные о дизайне" });
  }

  try {
    const claims = await verifyCanvaReturnToken(token);
    return redirectToStudio(request.url, { canva: "returned", design: claims.designId });
  } catch (error) {
    console.error("[canva/return]", error);
    return redirectToStudio(request.url, {
      canva: "error",
      message: error instanceof Error ? error.message : "Не удалось вернуться из Canva",
    });
  }
}
