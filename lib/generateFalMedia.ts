import { NextResponse } from "next/server";
import { pickString } from "@/lib/fal";
import {
  WAVESPEED_IMAGE_MODEL,
  WAVESPEED_IMAGE_TO_IMAGE_MODEL,
  WAVESPEED_VIDEO_DURATION_SECONDS,
  WAVESPEED_VIDEO_MODEL,
  WaveSpeedRequestError,
  extractImageUrl,
  extractVideoUrl,
  getWaveSpeedKey,
  mapAspectRatioToImageSize,
  runWaveSpeedModel,
} from "@/lib/wavespeed";
import {
  saveGeneratedImageToStorage,
  saveGenerationRecord,
} from "@/lib/saveGeneratedImage";
import {
  buildGenerationPrompt,
  imageStrength,
  resolveShotOption,
  shotKeepsReferenceImage,
} from "@/lib/shotPrompt";
import { describeProductFromPhoto } from "@/lib/describeProduct";

function missingWaveSpeedKeyResponse() {
  console.error("[WaveSpeedAI] WAVESPEED_API_KEY is missing from environment variables");
  return NextResponse.json(
    { error: "WAVESPEED_API_KEY API key is missing from .env.local" },
    { status: 500 }
  );
}

function unexpectedErrorResponse(scope: string, error: unknown) {
  console.error(`[${scope}] Unexpected error:`, error);
  return NextResponse.json(
    {
      error:
        "Internal server error: " +
        (error instanceof Error ? error.message : ""),
    },
    { status: 500 }
  );
}

function waveSpeedErrorResponse(scope: string, error: WaveSpeedRequestError) {
  console.error(`[${scope}] WaveSpeedAI error:`, error.message, error.payload);
  return NextResponse.json(
    { error: error.message },
    { status: error.status || 500 }
  );
}

export async function generateImageResponse(
  body: Record<string, unknown>,
  userId?: string
): Promise<NextResponse> {
  try {
    if (!getWaveSpeedKey()) {
      return missingWaveSpeedKeyResponse();
    }

    const prompt = pickString(body, "prompt");
    const imageUrl = pickString(body, "image_url", "imageUrl", "image");
    const aspectRatio = pickString(body, "aspect_ratio", "aspectRatio");
    const style = pickString(body, "style") || "commercial";
    const productName = pickString(body, "productName", "product_name");
    const category = pickString(body, "category");
    const contentType = pickString(body, "contentType", "content_type") || "photo";
    const shotType = pickString(body, "shotType", "shot_type") || "";

    if (!prompt && !imageUrl) {
      return NextResponse.json(
        { error: "prompt or image_url is required" },
        { status: 400 }
      );
    }

    const resolvedPrompt =
      prompt ||
      `Studio product placement, style: ${style}, professional studio lighting, 8k render, photorealistic`;

    const shotOption = resolveShotOption(category, shotType);
    const keepReference = Boolean(imageUrl) && shotKeepsReferenceImage(contentType, shotOption);
    const productDescription = imageUrl ? await describeProductFromPhoto(imageUrl) : null;
    const promptWithProduct = productDescription
      ? `Exact product from the photo: ${productDescription}. ${resolvedPrompt}`
      : resolvedPrompt;
    const promptWithRatio =
      aspectRatio
        ? `${promptWithProduct}. Framed in ${aspectRatio} aspect ratio.`
        : promptWithProduct;

    const model = keepReference ? WAVESPEED_IMAGE_TO_IMAGE_MODEL : WAVESPEED_IMAGE_MODEL;
    const finalPrompt = buildGenerationPrompt({
      prompt: promptWithRatio,
      categoryId: category,
      shotType,
      contentType,
      imageUrl,
      medium: "photo",
    });

    const input: Record<string, unknown> = {
      prompt: finalPrompt,
      size: mapAspectRatioToImageSize(aspectRatio),
      output_format: "jpeg",
    };

    if (keepReference && imageUrl) {
      input.image = imageUrl;
      input.strength = imageStrength(contentType, shotOption);
    }

    console.log("[generate-image] Calling WaveSpeedAI", {
      model,
      hasImage: keepReference,
      shotType: shotType || null,
      aspectRatio: aspectRatio || "3:4",
    });

    const result = await runWaveSpeedModel(model, input, {
      timeoutMs: 90_000,
    });

    const generatedImageUrl = extractImageUrl(result);

    if (!generatedImageUrl) {
      console.error("[generate-image] WaveSpeedAI did not return an output URL:", result);
      return NextResponse.json(
        { error: "WaveSpeedAI did not return an image" },
        { status: 500 }
      );
    }

    const storedUrl =
      (await saveGeneratedImageToStorage(generatedImageUrl)) || generatedImageUrl;

    const savedGeneration = await saveGenerationRecord({
      originalImageUrl: imageUrl || storedUrl,
      resultImageUrl: storedUrl,
      prompt: finalPrompt,
      style,
      productName,
      category,
      type: "photo",
      userId,
    });

    return NextResponse.json({
      success: true,
      resultUrl: storedUrl,
      image: { url: storedUrl },
      generation: savedGeneration,
    });
  } catch (error) {
    if (error instanceof WaveSpeedRequestError) {
      return waveSpeedErrorResponse("generate-image", error);
    }
    return unexpectedErrorResponse("generate-image", error);
  }
}

export async function generateVideoResponse(
  body: Record<string, unknown>,
  userId?: string
): Promise<NextResponse> {
  try {
    if (!getWaveSpeedKey()) {
      return missingWaveSpeedKeyResponse();
    }

    const prompt = pickString(body, "prompt");
    const imageUrl = pickString(body, "image_url", "imageUrl", "image");
    const style = pickString(body, "style") || "commercial";
    const productName = pickString(body, "productName", "product_name");
    const category = pickString(body, "category");
    const shotType = pickString(body, "shotType", "shot_type");

    if (!imageUrl) {
      return NextResponse.json(
        { error: "image_url is required for Motion Video Mode" },
        { status: 400 }
      );
    }

    const shotOption = resolveShotOption(category, shotType);
    const keepReference = shotKeepsReferenceImage("video", shotOption);
    const productDescription = await describeProductFromPhoto(imageUrl);
    const resolvedPrompt = buildGenerationPrompt({
      prompt: [
        productDescription ? `Exact product from the photo: ${productDescription}.` : "",
        prompt ||
          "Subtle cinematic product motion, professional lighting, the product stays clearly visible, smooth camera movement",
      ]
        .filter(Boolean)
        .join(" "),
      categoryId: category,
      shotType,
      imageUrl,
      medium: "video",
    });

    let videoSourceUrl = imageUrl;
    if (!keepReference) {
      const stillPrompt = buildGenerationPrompt({
        prompt: [
          productDescription ? `Exact product from the photo: ${productDescription}.` : "",
          prompt || "Commercial product photo of the requested shot",
        ]
          .filter(Boolean)
          .join(" "),
        categoryId: category,
        shotType,
        imageUrl,
        medium: "photo",
      });
      const stillResult = await runWaveSpeedModel(
        WAVESPEED_IMAGE_MODEL,
        {
          prompt: stillPrompt,
          size: "768*1024",
          output_format: "jpeg",
        },
        { timeoutMs: 60_000 }
      );
      const stillUrl = extractImageUrl(stillResult);
      if (!stillUrl) {
        return NextResponse.json(
          { error: "WaveSpeedAI did not return the shot image for the video" },
          { status: 500 }
        );
      }
      videoSourceUrl = stillUrl;
    }

    console.log("[generate-video] Calling WaveSpeedAI", {
      model: WAVESPEED_VIDEO_MODEL,
      hasImage: true,
      shotType: shotType || null,
      generatedStill: !keepReference,
      duration: WAVESPEED_VIDEO_DURATION_SECONDS,
    });

    const result = await runWaveSpeedModel(
      WAVESPEED_VIDEO_MODEL,
      {
        prompt: resolvedPrompt,
        image: videoSourceUrl,
        duration: WAVESPEED_VIDEO_DURATION_SECONDS,
      },
      {
        timeoutMs: keepReference ? 240_000 : 200_000,
      }
    );

    const generatedVideoUrl = extractVideoUrl(result);

    if (!generatedVideoUrl) {
      console.error("[generate-video] WaveSpeedAI did not return an output URL:", result);
      return NextResponse.json(
        { error: "WaveSpeedAI did not return a video" },
        { status: 500 }
      );
    }

    const storedUrl =
      (await saveGeneratedImageToStorage(generatedVideoUrl)) || generatedVideoUrl;

    const savedGeneration = await saveGenerationRecord({
      originalImageUrl: imageUrl,
      resultImageUrl: storedUrl,
      prompt: resolvedPrompt,
      style,
      productName,
      category,
      type: "video",
      userId,
    });

    return NextResponse.json({
      success: true,
      resultUrl: storedUrl,
      video: { url: storedUrl },
      generation: savedGeneration,
    });
  } catch (error) {
    if (error instanceof WaveSpeedRequestError) {
      return waveSpeedErrorResponse("generate-video", error);
    }
    return unexpectedErrorResponse("generate-video", error);
  }
}
