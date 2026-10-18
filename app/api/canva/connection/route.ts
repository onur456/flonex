import { NextResponse, type NextRequest } from "next/server";
import { revokeCanvaToken } from "@/lib/canva";
import { canvaErrorResponse, requireCanvaContext } from "@/lib/canvaRoute";
import { deleteCanvaConnection, getCanvaStatus } from "@/lib/canvaStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const context = await requireCanvaContext(request);
  if (context instanceof NextResponse) return context;

  try {
    return NextResponse.json(await getCanvaStatus(context.admin, context.userId));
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
