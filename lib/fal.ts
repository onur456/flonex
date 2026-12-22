/**
 * Compatibility layer. Generation now runs on WaveSpeedAI.
 * Existing imports of runFalModel, FAL_* models, and extractors keep working.
 */
export {
  WAVESPEED_IMAGE_MODEL as FAL_IMAGE_MODEL,
  WAVESPEED_IMAGE_TO_IMAGE_MODEL as FAL_IMAGE_TO_IMAGE_MODEL,
  WAVESPEED_VIDEO_MODEL as FAL_VIDEO_MODEL,
  WAVESPEED_3D_MODEL as FAL_3D_MODEL,
  WaveSpeedRequestError as FalRequestError,
  extractImageUrl,
  extractModelUrl,
  extractVideoUrl,
  formatWaveSpeedErrorPayload as formatFalErrorPayload,
  getWaveSpeedKey as getFalKey,
  mapAspectRatioToImageSize,
  runWaveSpeedModel as runFalModel,
} from "@/lib/wavespeed";

export type { WaveSpeedImageSize as FalImageSize } from "@/lib/wavespeed";

export interface FalFile {
  url: string;
  content_type?: string;
  file_name?: string;
  width?: number;
  height?: number;
}

export interface FalImageResult {
  images?: FalFile[];
  prompt?: string;
}

export interface FalVideoResult {
  video?: FalFile;
}

export interface FalModelResult {
  model_mesh?: FalFile;
}

export function pickString(
  body: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

export function asJsonRecord(value: unknown): Record<string, unknown> {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}
