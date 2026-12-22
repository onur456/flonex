import { NextResponse } from "next/server";
import { withSettledCharge } from "@/lib/billing";
import { asJsonRecord, pickString } from "@/lib/fal";
import {
  WAVESPEED_3D_MODEL,
  WaveSpeedRequestError,
  extractModelUrl,
  getWaveSpeedKey,
  runWaveSpeedModel,
} from "@/lib/wavespeed";
import { saveGenerationRecord } from "@/lib/saveGeneratedImage";
import { saveGlbToStorage } from "@/lib/save3dModel";

export const runtime = "nodejs";
export const maxDuration = 300;

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Image → 3D через WaveSpeedAI Trellis 2. GLB сразу кладём в `3d-models`, чтобы
 * просмотрщик не зависел от короткоживущих ссылок WaveSpeed.
 */
export async function POST(request: Request) {
  try {
    if (!getWaveSpeedKey()) {
      return NextResponse.json(
        { error: "WAVESPEED_API_KEY API key is missing from .env.local" },
        { status: 500 }
      );
    }

    const body = asJsonRecord(await request.json().catch(() => ({})));
    const imageUrl = pickString(body, "imageUrl", "image_url", "image");

    if (!imageUrl || !isHttpUrl(imageUrl)) {
      return NextResponse.json(
        { error: "imageUrl must be an http(s) URL of a product photo" },
        { status: 400 }
      );
    }

    return withSettledCharge(request, "GENERATION_3D", async (auth) => {
      try {
      console.log("[generate-3d] Calling WaveSpeedAI", { model: WAVESPEED_3D_MODEL });

      const result = await runWaveSpeedModel(
        WAVESPEED_3D_MODEL,
        {
          image: imageUrl,
          remove_background: true,
        },
        { timeoutMs: 240_000 }
      );

      const generatedModelUrl = extractModelUrl(result);

      if (!generatedModelUrl) {
        console.error("[generate-3d] WaveSpeedAI did not return an output URL:", result);
        return NextResponse.json(
          { error: "WaveSpeedAI did not return a 3D model" },
          { status: 500 }
        );
      }

      const storedUrl = (await saveGlbToStorage(generatedModelUrl)) || generatedModelUrl;
      const productName = pickString(body, "productName", "product_name");

      const savedGeneration = await saveGenerationRecord({
        originalImageUrl: imageUrl,
        resultImageUrl: storedUrl,
        prompt: "Image to 3D",
        style: "3d",
        productName,
        type: "3d",
        userId: auth.userId,
      });

      return NextResponse.json({
        success: true,
        modelUrl: storedUrl,
        sourceImageUrl: imageUrl,
        generation: savedGeneration,
      });
      } catch (error) {
        if (error instanceof WaveSpeedRequestError) {
          console.error("[generate-3d] WaveSpeedAI error:", error.message, error.payload);
          return NextResponse.json({ error: error.message }, { status: error.status || 500 });
        }
        throw error;
      }
    });
  } catch (error) {
    if (error instanceof WaveSpeedRequestError) {
      console.error("[generate-3d] WaveSpeedAI error:", error.message, error.payload);
      return NextResponse.json(
        { error: error.message },
        { status: error.status || 500 }
      );
    }

    console.error("[generate-3d] Unexpected error:", error);
    return NextResponse.json(
      {
        error:
          "Internal server error: " +
          (error instanceof Error ? error.message : ""),
      },
      { status: 500 }
    );
  }
}
