import { NextResponse, type NextRequest } from "next/server";
import { CANVA_NOT_CONFIGURED, isCanvaConfigured, revokeCanvaToken } from "@/lib/canva";
import { clearPendingCanvaCookie, readPendingCanvaCookie } from "@/lib/canvaPending";
import { canvaErrorResponse, requireCanvaAuth, requireCanvaContext } from "@/lib/canvaRoute";
import { deleteCanvaConnection, getCanvaStatus, saveCanvaConnection } from "@/lib/canvaStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const context = await requireCanvaAuth(request);
  if (context instanceof NextResponse) return context;

  if (!isCanvaConfigured) {
    return NextResponse.json({
      connected: false,
      displayName: null,
      connectedAt: null,
      configured: false,
      reason: CANVA_NOT_CONFIGURED,
    });
  }

  try {
    const pending = readPendingCanvaCookie(request);
    if (pending && pending.userId === context.userId) {
      await saveCanvaConnection(context.admin, context.userId, pending.tokens, pending.displayName);
    }
    const status = await getCanvaStatus(context.admin, context.userId);
    const response = NextResponse.json({ ...status, configured: true });
    if (pending) clearPendingCanvaCookie(response);
    return response;
  } catch (error) {
    return canvaErrorResponse("connection", error);
  }
}

/** Отключение: удаляем токены у себя и отзываем согласие в Canva. */
export async function DELETE(request: NextRequest) {
  const context = await requireCanvaContext(request);
  if (context instanceof NextResponse) return context;

  try {
    const refreshToken = await deleteCanvaConnection(context.admin, context.userId);
    if (refreshToken) {
      await revokeCanvaToken(refreshToken).catch((error) => console.warn("[canva/connection] revoke failed", error));
    }
    return NextResponse.json({ connected: false, displayName: null, connectedAt: null });
  } catch (error) {
    return canvaErrorResponse("connection", error);
  }
}
