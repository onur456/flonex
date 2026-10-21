import type { SocialMediaType } from "./social";
import { supabase } from "./supabase";
import { formatSupabaseError, isSupabaseConfigured } from "./supabaseConfig";

export type GenerationType = "photo" | "video" | "banner" | "3d";

export interface GenerationAsset {
  id: string;
  url: string;
  type: SocialMediaType;
  assetType: GenerationType;
  title: string;
  productName: string | null;
  previewUrl: string | null;
  createdAt: string;
}

const LIBRARY_SELECT =
  "id, url, result_image_url, original_image_url, type, title, product_name, created_at";
const LEGACY_SELECT = "id, result_image_url, original_image_url, created_at, product_name";

export function isVideoMediaUrl(url: string): boolean {
  const clean = url.split("?")[0].toLowerCase();
  return clean.endsWith(".mp4") || clean.endsWith(".webm") || clean.endsWith(".mov");
}

export function isModelMediaUrl(url: string): boolean {
  const clean = url.split("?")[0].toLowerCase();
  return clean.endsWith(".glb") || clean.endsWith(".gltf") || clean.endsWith(".usdz");
}

export function inferGenerationType(url: string, type?: string | null): GenerationType {
  if (type === "photo" || type === "video" || type === "banner" || type === "3d") return type;
  if (isModelMediaUrl(url)) return "3d";
  if (isVideoMediaUrl(url)) return "video";
  return "photo";
}

export function mediaTypeFromUrl(url: string): SocialMediaType {
  return isVideoMediaUrl(url) ? "video" : "image";
}

function asAsset(row: Record<string, unknown>): GenerationAsset | null {
  const url =
    (typeof row.url === "string" && row.url) ||
    (typeof row.result_image_url === "string" && row.result_image_url) ||
    "";
  if (!url) return null;
  const assetType = inferGenerationType(url, typeof row.type === "string" ? row.type : null);
  const title =
    (typeof row.title === "string" && row.title.trim()) ||
    (typeof row.product_name === "string" && row.product_name.trim()) ||
    (assetType === "3d" ? "3D model" : assetType === "video" ? "Motion video" : "Generation");
  const preview =
    assetType === "3d" && typeof row.original_image_url === "string" ? row.original_image_url : url;

  return {
    id: String(row.id),
    url,
    type: assetType === "video" ? "video" : "image",
    assetType,
    title,
    productName: (typeof row.product_name === "string" && row.product_name) || title,
    previewUrl: preview,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

/** История генераций: фото, видео, баннеры и 3D из `generations` (+ legacy 3D). */
export async function fetchGenerationAssets(limit = 24): Promise<GenerationAsset[]> {
  if (!isSupabaseConfigured) {
    throw new Error(formatSupabaseError("Cannot load generations"));
  }

  const primary = await supabase
    .from("generations")
    .select(LIBRARY_SELECT)
    .order("created_at", { ascending: false })
    .limit(limit);

  const query = primary.error
    ? await supabase
        .from("generations")
        .select(LEGACY_SELECT)
        .order("created_at", { ascending: false })
        .limit(limit)
    : primary;

  if (query.error) {
    throw new Error(formatSupabaseError(query.error));
  }

  const assets = (query.data ?? [])
    .map((row) => asAsset(row as Record<string, unknown>))
    .filter((row): row is GenerationAsset => Boolean(row));

  const seen = new Set(assets.map((asset) => asset.url));
  const models = await supabase
    .from("generated_models")
    .select("id, model_url, source_image_url, product_name, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  for (const model of models.data ?? []) {
    const modelUrl = typeof model.model_url === "string" ? model.model_url : "";
    if (!modelUrl || seen.has(modelUrl)) continue;
    seen.add(modelUrl);
    assets.push({
      id: `model-${model.id}`,
      url: modelUrl,
      type: "image",
      assetType: "3d",
      title: (typeof model.product_name === "string" && model.product_name.trim()) || "3D model",
      productName: typeof model.product_name === "string" ? model.product_name : null,
      previewUrl: typeof model.source_image_url === "string" ? model.source_image_url : null,
      createdAt: String(model.created_at ?? new Date().toISOString()),
    });
  }

  return assets
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit);
}

export async function deleteGenerationAsset(id: string): Promise<void> {
  if (id.startsWith("model-")) {
    const { error } = await supabase.from("generated_models").delete().eq("id", id.slice("model-".length));
    if (error) throw new Error(formatSupabaseError(error));
    return;
  }

  const { error } = await supabase.from("generations").delete().eq("id", id);
  if (error) throw new Error(formatSupabaseError(error));
}

export function fileNameForAsset(asset: GenerationAsset): string {
  const base = (asset.title || "flonex-asset").replace(/[^\w.-]+/g, "-").slice(0, 40);
  const ext = asset.url.split("?")[0].split(".").pop()?.toLowerCase();
  if (asset.assetType === "3d") return `${base}.glb`;
  if (asset.assetType === "video") return `${base}.${ext && ext.length <= 4 ? ext : "mp4"}`;
  return `${base}.${ext === "jpg" || ext === "jpeg" || ext === "webp" ? ext : "png"}`;
}
