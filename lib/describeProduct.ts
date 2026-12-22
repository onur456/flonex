import {
  GEMINI_ANALYZE_MODELS,
  generateGeminiContent,
} from "@/lib/gemini";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function readGeminiText(result: unknown): string {
  const payload = result as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
}

async function describeProductFromPhotoInner(imageUrl: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || !isHttpUrl(imageUrl)) return null;

  try {
    const response = await fetch(imageUrl, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) return null;

    const mimeType = response.headers.get("content-type")?.split(";")[0]?.trim() || "";
    if (!mimeType.startsWith("image/")) return null;

    const bytes = await response.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) return null;

    const { result } = await generateGeminiContent({
      apiKey,
      models: GEMINI_ANALYZE_MODELS,
      attemptsPerModel: 1,
      body: {
        contents: [
          {
            parts: [
              {
                text: "Describe only the product in this photo in 2 or 3 English sentences. Include the exact visible color, wash, material, cut, shape, pattern, hardware, stitching, and distinctive details. Do not describe the background. Do not invent a brand, color, or feature that is not visible. Return only the description.",
              },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: Buffer.from(bytes).toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.1 },
      },
    });

    const text = readGeminiText(result).replace(/^["']|["']$/g, "");
    return text || null;
  } catch (error) {
    console.error("[describe-product] Failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function describeProductFromPhoto(imageUrl: string): Promise<string | null> {
  return Promise.race([
    describeProductFromPhotoInner(imageUrl),
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 15_000);
    }),
  ]);
}
