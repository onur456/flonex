import { NextResponse, type NextRequest } from "next/server";
import { CANVA_NOT_CONFIGURED, isCanvaConfigured, revokeCanvaToken } from "@/lib/canva";
import { canvaErrorResponse, requireCanvaAuth, requireCanvaContext } from "@/lib/canvaRoute";
import { deleteCanvaConnection, getCanvaStatus } from "@/lib/canvaStore";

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
    const status = await getCanvaStatus(context.admin, context.userId);
    return NextResponse.json({ ...status, configured: true });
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
