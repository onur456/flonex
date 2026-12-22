import { findCategory, findOption, type CategoryOption } from "@/lib/categories";

const CARD_FIDELITY =
  "exact same product from the reference photo, preserve original colors, materials, shape and pattern. macro commercial product photography, ultra sharp focus, realistic reflections, clean studio lighting, rich micro-texture, natural shadows. no borders, no white bars, no letterbox, no text, no watermarks, no collages, no extra UI elements, no floating graphics";

function shotText(option: CategoryOption | undefined): string {
  if (!option) return "";
  return `${option.id} ${option.title} ${option.subtitle} ${option.prompt}`.toLowerCase();
}

export function resolveShotOption(
  categoryId: string | undefined,
  shotType: string | undefined
): CategoryOption | undefined {
  if (!categoryId || !shotType) return undefined;
  const category = findCategory(categoryId);
  if (!category) return undefined;
  return findOption(category, shotType);
}

export function isDetailShot(option: CategoryOption | undefined): boolean {
  return /macro|close-up|close up|detail|swatch|cropped/.test(shotText(option));
}

export function imageStrength(contentType: string, option: CategoryOption | undefined): number {
  if (contentType === "card" || isDetailShot(option)) return 0.45;
  return 0.55;
}

/** Flat, catalog, detail, and card shots can stay close to the uploaded photo. Every other shot needs a new scene. */
export function shotKeepsReferenceImage(
  contentType: string | undefined,
  option: CategoryOption | undefined
): boolean {
  if (contentType === "card") return true;
  if (!option) return true;
  if (isDetailShot(option)) return true;
  return /flat_lay|props_flat_lay|packaging|clean_studio|studio_isolated/.test(option.id);
}

export function buildGenerationPrompt(input: {
  prompt: string;
  categoryId?: string;
  shotType?: string;
  contentType?: string;
  imageUrl?: string;
  medium: "photo" | "video";
}): string {
  const option = resolveShotOption(input.categoryId, input.shotType);
  const category = input.categoryId ? findCategory(input.categoryId) : undefined;
  const parts = [input.prompt.trim()];

  if (category) {
    parts.push(`Product category: ${category.title}.`);
  }

  if (option) {
    parts.push(
      `Required shot: ${option.title}. ${option.prompt}. The ${input.medium} must clearly show this shot.`
    );
  }

  if (input.imageUrl) {
    parts.push(
      "The reference photo shows the exact product. Keep the same colors, materials, shape, pattern and texture. Do not invent a different product."
    );

    if (input.medium === "photo") {
      parts.push(
        "Create a new photograph for the requested shot. Do not return a cropped copy of the reference photo."
      );
    } else {
      parts.push(
        "Animate this same product. Keep it recognizable in every frame. Do not replace it with a different item."
      );
    }
  }

  if (option && !shotKeepsReferenceImage(input.contentType, option)) {
    parts.push(
      "This shot needs a new scene. Do not show the product lying flat on a plain white background. Do not copy the layout of a catalog packshot."
    );
  }

  if (option && /worn|wearing/.test(shotText(option))) {
    parts.push("A real person must be visibly wearing the product.");
  } else if (option && /held|in hands|being used|in use/.test(shotText(option))) {
    parts.push("The product must be visibly held or used, at a realistic scale.");
  }

  if (option && !isDetailShot(option)) {
    parts.push("Show the entire product in frame, uncropped.");
  }

  let prompt = parts.filter(Boolean).join(" ");

  if (
    input.contentType === "card" &&
    !prompt.includes("exact same product from the reference photo")
  ) {
    prompt = `${prompt} ${CARD_FIDELITY}`;
  }

  return prompt;
}
