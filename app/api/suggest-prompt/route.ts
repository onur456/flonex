import { NextResponse } from "next/server";
import {
  GEMINI_ANALYZE_MODELS,
  generateGeminiContent,
} from "@/lib/gemini";

export const maxDuration = 30;

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function fallbackPrompt(productName: string, shotTypePrompt: string): string {
  const subject = productName.trim() || "the product from the reference photo";
  const scene = shotTypePrompt.trim() || "commercial studio product photo";
  return `${subject}, exact same product from the reference photo, preserve original colors, materials, shape and pattern, ${scene}`;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

async function loadReferenceImage(
  imageUrl: string
): Promise<{ mimeType: string; base64Data: string } | null> {
  const response = await fetch(imageUrl, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) return null;

  const mimeType = response.headers.get("content-type")?.split(";")[0]?.trim() || "";
  if (!mimeType.startsWith("image/")) return null;

  const bytes = await response.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) return null;

  return {
    mimeType,
    base64Data: Buffer.from(bytes).toString("base64"),
  };
}

function readGeminiText(result: unknown): string {
  const payload = result as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));

    const contentType = typeof body?.contentType === "string" ? body.contentType : "photo";
    const style = typeof body?.style === "string" ? body.style : "commercial";
    const productName = typeof body?.productName === "string" ? body.productName : "";
    const category = typeof body?.category === "string" ? body.category : "";
    const shotType = typeof body?.shotType === "string" ? body.shotType : "";
    const shotTypePrompt =
      typeof body?.shotTypePrompt === "string" ? body.shotTypePrompt : "";
    const imageUrl = typeof body?.imageUrl === "string" ? body.imageUrl.trim() : "";

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("[Gemini API] GEMINI_API_KEY is missing");
      return NextResponse.json({
        prompt: fallbackPrompt(productName, shotTypePrompt),
      });
    }

    const reference =
      imageUrl && isHttpUrl(imageUrl) ? await loadReferenceImage(imageUrl) : null;

    const promptText = `
You are writing one English prompt for commercial product photography.

Look at the attached product photo when it is provided. Describe THIS exact product. Do not invent a different item, metal, color, stone, or pattern.

Required product facts, copied from the photo when one is attached:
- primary material
- exact body color
- colors of inlays, inserts, stones, or patterns
- shape
- surface texture

If a photo is attached, name only the product visible in that photo. Do not substitute a different metal, color, stone, or pattern. Do not describe a product that is not in the photo.
If no photo is attached, stay generic and do not invent a specific product design.

Content type: ${contentType}
Style: ${style}
${productName ? `Product name hint: ${productName}` : ""}
${category ? `Category: ${category}` : ""}
${shotType ? `Shot type: ${shotType}` : ""}
${shotTypePrompt ? `Shot type means: ${shotTypePrompt}` : ""}

Instructions:
- Keep the product identical to the reference photo.
- The selected shot type must be obvious in the final result, for this category and for photo, card, or video.
- Follow the shot type meaning exactly. If that shot shows the product worn, held, served, opened, poured, or placed in a scene, the prompt must say so.
- You may change the scene, lighting, and camera described by the shot type. Do not copy the reference photo's framing unless the shot asks for that.
- Return ONLY the prompt text.
- Do NOT use quotation marks.
- Do NOT add introductions or explanations.
- Keep it under 70 words so the product facts are not dropped.
`;

    const parts: Array<Record<string, unknown>> = [{ text: promptText }];
    if (reference) {
      parts.push({
        inline_data: {
          mime_type: reference.mimeType,
          data: reference.base64Data,
        },
      });
    }

    const { result } = await generateGeminiContent({
      apiKey,
      models: GEMINI_ANALYZE_MODELS,
      attemptsPerModel: 1,
      body: {
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.4,
        },
      },
    });

    const generatedText = readGeminiText(result);
    if (generatedText) {
      return NextResponse.json({ prompt: generatedText });
    }

    return NextResponse.json({
      prompt: fallbackPrompt(productName, shotTypePrompt),
    });
  } catch (error) {
    console.error(
      "[Gemini Error Details]:",
      error instanceof Error ? error.message : error
    );

    return NextResponse.json(
      { error: "AI Idea could not generate a prompt. Try again." },
      { status: 502 }
    );
  }
}
