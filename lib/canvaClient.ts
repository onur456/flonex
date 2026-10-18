import { supabase } from "./supabase";

export class CanvaClientError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "CanvaClientError";
    this.status = status;
    this.code = code;
  }
}

export interface CanvaConnection {
  connected: boolean;
  displayName: string | null;
  connectedAt: string | null;
  configured?: boolean;
  reason?: string;
}

export interface CanvaDesignLink {
  designId: string;
  title: string;
  editUrl: string;
}

export interface CanvaImportResult {
  generationId: string;
  imageUrl: string;
  title: string | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    throw new CanvaClientError("Войдите в аккаунт, чтобы работать с Canva", 401);
  }

  const res = await fetch(path, {
    ...init,
    headers: { ...init?.headers, Authorization: `Bearer ${session.access_token}` },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!res.ok) {
    throw new CanvaClientError(data.error || `Status ${res.status}`, res.status, data.code ?? null);
  }
  return data;
}

export function fetchCanvaConnection(): Promise<CanvaConnection> {
  return request("/api/canva/connection");
}

export function disconnectCanva(): Promise<CanvaConnection> {
  return request("/api/canva/connection", { method: "DELETE" });
}

export function startCanvaOAuth(): Promise<{ url: string; redirectUri: string }> {
  return request("/api/canva/oauth/start", { method: "POST" });
}

export function createCanvaDesign(
  image: Blob,
  options: { title: string; width: number; height: number; returnView?: string }
): Promise<CanvaDesignLink> {
  const query = new URLSearchParams({
    title: options.title,
    width: String(options.width),
    height: String(options.height),
    returnView: options.returnView ?? "banner-studio",
  });
  return request(`/api/canva/designs?${query.toString()}`, {
    method: "POST",
    headers: { "Content-Type": image.type || "image/png" },
    body: image,
  });
}

export function importCanvaDesign(designId: string): Promise<CanvaImportResult> {
  return request(`/api/canva/designs/${encodeURIComponent(designId)}/import`, { method: "POST" });
}
