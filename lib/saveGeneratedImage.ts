import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { formatSupabaseError, supabase } from "./supabase";

export type GenerationType = "photo" | "video" | "banner" | "3d";

function inferType(url: string): GenerationType {
  const clean = url.split("?")[0].toLowerCase();
  if (clean.endsWith(".glb") || clean.endsWith(".gltf") || clean.endsWith(".usdz")) return "3d";
  if (clean.endsWith(".mp4") || clean.endsWith(".webm") || clean.endsWith(".mov")) return "video";
  return "photo";
}

function extensionFromContentType(contentType: string): string {
  if (contentType.includes("mp4")) return "mp4";
  if (contentType.includes("webm")) return "webm";
  if (contentType.includes("quicktime")) return "mov";
  if (contentType.includes("jpeg")) return "jpg";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("png")) return "png";
  if (contentType.includes("gltf") || contentType.includes("model")) return "glb";
  return "bin";
}

export async function saveGeneratedImageToStorage(
  imageUrl: string
): Promise<string | null> {
  try {
    const response = await fetch(imageUrl);
    if (!response.ok) {
      console.error("Failed to download generated image:", response.status);
      return null;
    }

    const contentType = response.headers.get("content-type") || "image/png";
    const ext = extensionFromContentType(contentType);
    const fileName = `generated-${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${ext}`;
    const imageBuffer = await response.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from("generations")
      .upload(fileName, imageBuffer, {
        contentType,
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadError) {
      console.error("Storage upload error:", formatSupabaseError(uploadError));
      return null;
    }

    const { data: publicUrlData } = supabase.storage
      .from("generations")
      .getPublicUrl(fileName);

    return publicUrlData.publicUrl;
  } catch (err) {
    console.error("saveGeneratedImageToStorage error:", formatSupabaseError(err));
    return null;
  }
}

export async function uploadGenerationBlob(input: {
  blob: Blob;
  fileName: string;
  contentType?: string;
}): Promise<string | null> {
  const { error } = await supabase.storage.from("generations").upload(input.fileName, input.blob, {
    contentType: input.contentType || input.blob.type || "application/octet-stream",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    console.error("Storage upload error:", formatSupabaseError(error));
    return null;
  }
  return supabase.storage.from("generations").getPublicUrl(input.fileName).data.publicUrl;
}

export interface SavedGeneration {
  id: string;
  original_image_url: string;
  result_image_url: string;
  prompt: string | null;
  style: string | null;
  created_at: string;
}

export async function saveGenerationRecord(data: {
  originalImageUrl: string;
  resultImageUrl: string;
  prompt: string;
  style: string;
  productName?: string;
  category?: string;
  type?: GenerationType;
  userId?: string | null;
}): Promise<SavedGeneration | null> {
  const type = data.type ?? inferType(data.resultImageUrl);
  const title = data.productName?.trim() || defaultTitle(type);
  const row = {
    original_image_url: data.originalImageUrl,
    result_image_url: data.resultImageUrl,
    url: data.resultImageUrl,
    prompt: data.prompt,
    style: data.style,
    product_name: data.productName || null,
    category: data.category || null,
    type,
    title,
    user_id: data.userId || null,
  };

  const admin = getSupabaseAdmin();
  const client = admin ?? supabase;
  const { data: record, error } = await client.from("generations").insert([row]).select("*").single();

  if (!error) {
    return record as SavedGeneration;
  }

  console.warn("[generations] insert with library columns failed, retrying core columns:", error.message);
  const { data: fallback, error: fallbackError } = await client
    .from("generations")
    .insert([
      {
        original_image_url: data.originalImageUrl,
        result_image_url: data.resultImageUrl,
        prompt: data.prompt,
        style: data.style,
        product_name: data.productName || null,
        category: data.category || null,
      },
    ])
    .select("*")
    .single();

  if (fallbackError) {
    console.error("generations insert error:", formatSupabaseError(fallbackError));
    return null;
  }

  return fallback as SavedGeneration;
}

function defaultTitle(type: GenerationType): string {
  if (type === "video") return "Motion video";
  if (type === "banner") return "Banner";
  if (type === "3d") return "3D model";
  return "Product photo";
}
