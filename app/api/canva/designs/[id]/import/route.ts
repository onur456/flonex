import { NextResponse, type NextRequest } from "next/server";
import { exportCanvaDesignPng, fetchCanvaDesignTitle, isCanvaDesignId } from "@/lib/canva";
import { canvaErrorResponse, requireCanvaContext } from "@/lib/canvaRoute";
import { getCanvaAccessToken } from "@/lib/canvaStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BUCKET = "generations";

/**
 * Забирает дизайн из Canva обратно: экспорт PNG, копия в Storage (ссылки
 * Canva живут сутки) и запись в историю генераций.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const context = await requireCanvaContext(request);
  if (context instanceof NextResponse) return context;

  const { id: designId } = await params;
  if (!isCanvaDesignId(designId)) {
    return NextResponse.json({ error: "Некорректный id дизайна Canva" }, { status: 400 });
  }

  try {
    const accessToken = await getCanvaAccessToken(context.admin, context.userId);
    const [exportUrl, title] = await Promise.all([
      exportCanvaDesignPng(accessToken, designId),
      fetchCanvaDesignTitle(accessToken, designId).catch(() => null),
    ]);

    const download = await fetch(exportUrl, { cache: "no-store" });
    if (!download.ok) throw new Error(`Не удалось скачать экспорт Canva (${download.status})`);
    const bytes = await download.arrayBuffer();

    const fileName = `canva-${designId}-${Date.now()}.png`;
    const { error: uploadError } = await context.admin.storage
      .from(BUCKET)
      .upload(fileName, bytes, { contentType: "image/png", cacheControl: "31536000", upsert: false });
    if (uploadError) throw new Error(`Storage: ${uploadError.message}`);

    const imageUrl = context.admin.storage.from(BUCKET).getPublicUrl(fileName).data.publicUrl;
    const { data: generation, error: insertError } = await context.admin
      .from("generations")
      .insert({
        original_image_url: imageUrl,
        result_image_url: imageUrl,
        prompt: "Edited in Canva",
        style: "canva",
        product_name: title,
      })
      .select("id")
      .single()
      .overrideTypes<{ id: string }, { merge: false }>();
    if (insertError) throw new Error(`generations: ${insertError.message}`);

    return NextResponse.json({ generationId: generation.id, imageUrl, title });
  } catch (error) {
    return canvaErrorResponse("import", error);
  }
}
