const WAVESPEED_BASE_URL = "https://api.wavespeed.ai/api/v3";

export const WAVESPEED_IMAGE_MODEL = "wavespeed-ai/z-image/turbo";
/** Same Z-Image Turbo family, dedicated image-to-image endpoint. Same $0.005 price. */
export const WAVESPEED_IMAGE_TO_IMAGE_MODEL = "wavespeed-ai/z-image-turbo/image-to-image";
/** Published Wan 3.0 image-to-video slug. Change this if WaveSpeed renames the model. */
export const WAVESPEED_VIDEO_MODEL = "alibaba/wan-3.0/image-to-video";
export const WAVESPEED_3D_MODEL = "wavespeed-ai/trellis-2/image-to-3d";

export const WAVESPEED_VIDEO_DURATION_SECONDS = 5;

const FAILURE_STATUSES = new Set(["failed", "cancelled", "timeout", "deleted"]);
const POLL_START_MS = 2_000;
const POLL_MAX_MS = 10_000;
const POLL_STEP_MS = 1_000;

export type WaveSpeedImageSize =
  | "1024*1024"
  | "768*1024"
  | "576*1024"
  | "1024*768"
  | "1024*576";

export class WaveSpeedRequestError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(status: number, message: string, payload?: unknown) {
    super(message);
    this.name = "WaveSpeedRequestError";
    this.status = status;
    this.payload = payload;
  }
}

export function getWaveSpeedKey(): string | null {
  const key = process.env.WAVESPEED_API_KEY?.trim();
  return key || null;
}

export function mapAspectRatioToImageSize(
  aspectRatio: string | undefined
): WaveSpeedImageSize {
  switch (aspectRatio) {
    case "1:1":
      return "1024*1024";
    case "3:4":
      return "768*1024";
    case "9:16":
      return "576*1024";
    case "4:3":
      return "1024*768";
    case "16:9":
      return "1024*576";
    default:
      return "768*1024";
  }
}

export function formatWaveSpeedErrorPayload(payload: unknown): string {
  if (!payload) return "Unknown WaveSpeedAI error";
  if (typeof payload === "string") return payload;
  if (typeof payload !== "object") return String(payload);

  const data = payload as Record<string, unknown>;
  if (typeof data.error === "string" && data.error.trim()) return data.error;
  if (typeof data.message === "string" && data.message.trim()) return data.message;

  if (data.data && typeof data.data === "object") {
    const nested = data.data as Record<string, unknown>;
    if (typeof nested.error === "string" && nested.error.trim()) return nested.error;
    if (typeof nested.status === "string" && nested.status.trim()) return nested.status;
  }

  try {
    return JSON.stringify(payload);
  } catch {
    return "Unknown WaveSpeedAI error";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => ({}));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function authHeaders(apiKey: string): HeadersInit {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

function isSuccessCode(payload: Record<string, unknown> | null): boolean {
  if (!payload) return false;
  return payload.code === 200 || payload.code === "200";
}

function readTaskId(payload: Record<string, unknown> | null): string | null {
  const data = asRecord(payload?.data);
  if (typeof data?.id === "string" && data.id.trim()) return data.id.trim();
  return null;
}

function readResultData(payload: unknown): Record<string, unknown> | null {
  const body = asRecord(payload);
  if (!body) return null;
  const nested = asRecord(body.data);
  if (nested && (typeof nested.status === "string" || Array.isArray(nested.outputs))) {
    return nested;
  }
  if (typeof body.status === "string" || Array.isArray(body.outputs)) {
    return body;
  }
  return nested ?? body;
}

async function pollWaveSpeedResult(
  taskId: string,
  apiKey: string,
  timeoutMs: number
): Promise<Record<string, unknown>> {
  const startedAt = Date.now();
  let intervalMs = POLL_START_MS;
  const resultUrl = `${WAVESPEED_BASE_URL}/predictions/${encodeURIComponent(taskId)}/result`;

  while (Date.now() - startedAt < timeoutMs) {
    await sleep(intervalMs);
    intervalMs = Math.min(POLL_MAX_MS, intervalMs + POLL_STEP_MS);

    let response: Response;
    try {
      response = await fetch(resultUrl, {
        method: "GET",
        headers: authHeaders(apiKey),
      });
    } catch (error) {
      console.error("[WaveSpeedAI] Result poll network error:", error);
      continue;
    }

    const payload = await readJson(response);

    if (!response.ok) {
      if (response.status === 429 || response.status >= 500) {
        console.error("[WaveSpeedAI] Temporary result poll error:", response.status, payload);
        continue;
      }

      console.error("[WaveSpeedAI] Result poll failed:", payload);
      throw new WaveSpeedRequestError(
        response.status,
        `WaveSpeedAI status ${response.status}: ${formatWaveSpeedErrorPayload(payload)}`,
        payload
      );
    }

    const data = readResultData(payload);
    const status = typeof data?.status === "string" ? data.status : "";

    if (status === "completed") {
      return data ?? {};
    }

    if (FAILURE_STATUSES.has(status)) {
      const message =
        (typeof data?.error === "string" && data.error.trim()) || status;
      console.error("[WaveSpeedAI] Task ended:", taskId, status, data?.error);
      throw new WaveSpeedRequestError(500, message, payload);
    }
  }

  throw new WaveSpeedRequestError(
    504,
    `WaveSpeedAI status 504: generation timed out after ${Math.round(timeoutMs / 1000)}s`
  );
}

export async function runWaveSpeedModel(
  model: string,
  input: Record<string, unknown>,
  options?: {
    timeoutMs?: number;
    pollMs?: number;
  }
): Promise<unknown> {
  const apiKey = getWaveSpeedKey();

  if (!apiKey) {
    console.error("[WaveSpeedAI] WAVESPEED_API_KEY is missing from environment variables");
    throw new WaveSpeedRequestError(
      500,
      "WAVESPEED_API_KEY API key is missing from .env.local"
    );
  }

  const timeoutMs = options?.timeoutMs ?? 120_000;

  // Submit once. A retry after an unclear failure can create a second billed task.
  const response = await fetch(`${WAVESPEED_BASE_URL}/${model}`, {
    method: "POST",
    headers: authHeaders(apiKey),
    body: JSON.stringify(input),
  });

  const payload = await readJson(response);
  const body = asRecord(payload);

  if (!response.ok || !isSuccessCode(body)) {
    console.error("[WaveSpeedAI] Submit failed:", {
      model,
      status: response.status,
      payload,
    });
    throw new WaveSpeedRequestError(
      response.ok ? 502 : response.status,
      `WaveSpeedAI status ${response.status}: ${formatWaveSpeedErrorPayload(payload)}`,
      payload
    );
  }

  const taskId = readTaskId(body);
  if (!taskId) {
    console.error("[WaveSpeedAI] Submit response did not contain data.id:", payload);
    throw new WaveSpeedRequestError(
      502,
      "WaveSpeedAI did not return a task id",
      payload
    );
  }

  console.log("[WaveSpeedAI] Polling task:", taskId);
  return pollWaveSpeedResult(taskId, apiKey, timeoutMs);
}

function firstOutputUrl(payload: unknown): string | null {
  const visit = (value: unknown, depth: number): string | null => {
    if (depth > 3 || value == null) return null;

    if (typeof value === "string" && /^https?:\/\//i.test(value)) {
      return value;
    }

    const record = asRecord(value);
    if (!record) return null;

    if (typeof record.url === "string" && record.url.trim()) {
      return record.url.trim();
    }

    const outputs = record.outputs;
    if (Array.isArray(outputs) && outputs.length > 0) {
      const first = outputs[0];
      if (typeof first === "string" && first.trim()) return first.trim();
      const nested = visit(first, depth + 1);
      if (nested) return nested;
    }

    if (record.data && record.data !== value) {
      return visit(record.data, depth + 1);
    }

    return null;
  };

  return visit(payload, 0);
}

export function extractImageUrl(payload: unknown): string | null {
  const fromOutputs = firstOutputUrl(payload);
  if (fromOutputs) return fromOutputs;

  const data = asRecord(payload);
  if (!data) return null;

  const images = data.images;
  if (Array.isArray(images) && images[0] && typeof images[0] === "object") {
    const url = (images[0] as { url?: unknown }).url;
    if (typeof url === "string" && url) return url;
  }

  if (data.image && typeof data.image === "object") {
    const url = (data.image as { url?: unknown }).url;
    if (typeof url === "string" && url) return url;
  }

  if (typeof data.image === "string" && data.image) return data.image;

  if (data.data && data.data !== payload) return extractImageUrl(data.data);
  return null;
}

export function extractVideoUrl(payload: unknown): string | null {
  const fromOutputs = firstOutputUrl(payload);
  if (fromOutputs) return fromOutputs;

  const data = asRecord(payload);
  if (!data) return null;

  if (data.video && typeof data.video === "object") {
    const url = (data.video as { url?: unknown }).url;
    if (typeof url === "string" && url) return url;
  }

  if (typeof data.video_url === "string" && data.video_url) return data.video_url;
  if (data.data && data.data !== payload) return extractVideoUrl(data.data);
  return null;
}

export function extractModelUrl(payload: unknown): string | null {
  const fromOutputs = firstOutputUrl(payload);
  if (fromOutputs) return fromOutputs;

  const data = asRecord(payload);
  if (!data) return null;

  if (data.model_mesh && typeof data.model_mesh === "object") {
    const url = (data.model_mesh as { url?: unknown }).url;
    if (typeof url === "string" && url) return url;
  }

  if (data.model && typeof data.model === "object") {
    const url = (data.model as { url?: unknown }).url;
    if (typeof url === "string" && url) return url;
  }

  if (typeof data.model_url === "string" && data.model_url) return data.model_url;
  if (data.data && data.data !== payload) return extractModelUrl(data.data);
  return null;
}
