import { NextResponse, type NextRequest } from "next/server";
import {
  createCanvaDesign,
  isValidCanvaDesignSize,
  uploadCanvaAsset,
  withCorrelationState,
} from "@/lib/canva";
import { canvaErrorResponse, requireCanvaContext } from "@/lib/canvaRoute";
import { getCanvaAccessToken } from "@/lib/canvaStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/**
 * «Edit in Canva»: тело запроса — сама картинка, параметры — в query.
 * Картинка уходит в библиотеку пользователя, затем создаётся дизайн того же
 * размера с этим ассетом, и клиент получает ссылку на редактор.
 */
export async function POST(request: NextRequest) {
  const context = await requireCanvaContext(request);
  if (context instanceof NextResponse) return context;

  const params = request.nextUrl.searchParams;
  const width = Number(params.get("width"));
  const height = Number(params.get("height"));
  const title = params.get("title")?.trim().slice(0, 255) || "FLONEX design";
  const returnView = params.get("returnView") ?? "banner-studio";

  if (!isValidCanvaDesignSize(width, height)) {
    return NextResponse.json({ error: "Размер дизайна вне лимитов Canva (40–8000 px, до 25 Мпикс)" }, { status: 400 });
  }
  if (!/^[a-z-]{1,40}$/.test(returnView)) {
    return NextResponse.json({ error: "Некорректный returnView" }, { status: 400 });
  }

  const contentType = request.headers.get("content-type")?.split(";")[0].trim() ?? "";
  if (!IMAGE_TYPES.has(contentType)) {
    return NextResponse.json({ error: "Нужна картинка PNG, JPEG или WebP" }, { status: 415 });
  }

  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) {
    return NextResponse.json({ error: "Пустое изображение" }, { status: 400 });
  }
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Изображение больше 25 МБ" }, { status: 413 });
  }

  try {
    const accessToken = await getCanvaAccessToken(context.admin, context.userId);
    const assetId = await uploadCanvaAsset(accessToken, bytes, title);
    const design = await createCanvaDesign(accessToken, { assetId, title, width, height });

    return NextResponse.json({
      designId: design.id,
      title: design.title ?? title,
      editUrl: withCorrelationState(design.editUrl, returnView),
    });
  } catch (error) {
    return canvaErrorResponse("designs", error);
  }
}
