export type CanvasTool = "remove-bg" | "inpaint" | "upscale" | "object-swap";

export type UpscaleFactor = 2 | 4;

export const UPSCALE_FACTORS: UpscaleFactor[] = [2, 4];

export const BRUSH_SIZE = { min: 4, max: 120, default: 32 } as const;

export interface CanvasToolMeta {
  id: CanvasTool;
  title: string;
  description: string;
  actionLabel: string;
}

export const CANVAS_TOOLS: CanvasToolMeta[] = [
  {
    id: "remove-bg",
    title: "Remove Background",
    description: "Cut the product out on a transparent background",
    actionLabel: "Remove Background",
  },
  {
    id: "inpaint",
    title: "Brush Inpainting",
    description: "Paint over an area and describe what should replace it",
    actionLabel: "Generate Fill",
  },
  {
    id: "upscale",
    title: "4K Smart Upscale",
    description: "Increase resolution while keeping edges sharp",
    actionLabel: "Upscale Image",
  },
  {
    id: "object-swap",
    title: "Object Swap",
    description: "Replace one object in the scene with another",
    actionLabel: "Swap Object",
  },
];

export interface CanvasImage {
  url: string;
  label: string;
  source: "generation" | "upload";
}

export type CanvasToolRequest =
  | { tool: "remove-bg"; imageUrl: string }
  | { tool: "inpaint"; imageUrl: string; maskDataUrl: string; prompt: string }
  | { tool: "upscale"; imageUrl: string; factor: UpscaleFactor }
  | { tool: "object-swap"; imageUrl: string; target: string; replacement: string };

export interface CanvasToolResult {
  tool: CanvasTool;
  imageUrl: string;
  /** true, пока инструмент не подключён к реальному API и картинка не меняется. */
  simulated: boolean;
  message: string;
}

const SIMULATED_LATENCY_MS: Record<CanvasTool, number> = {
  "remove-bg": 1400,
  inpaint: 2200,
  upscale: 1800,
  "object-swap": 2200,
};

function describe(request: CanvasToolRequest): string {
  switch (request.tool) {
    case "remove-bg":
      return "Background removed";
    case "inpaint":
      return `Inpainted: “${request.prompt}”`;
    case "upscale":
      return `Upscaled ×${request.factor}`;
    case "object-swap":
      return `Swapped “${request.target}” → “${request.replacement}”`;
  }
}

/**
 * Заглушка вызова AI-инструмента. Возвращает исходную картинку после задержки;
 * при подключении API сюда встанет POST на соответствующий /api route.
 */
export async function runCanvasTool(
  request: CanvasToolRequest,
  signal?: AbortSignal
): Promise<CanvasToolResult> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, SIMULATED_LATENCY_MS[request.tool]);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

  return {
    tool: request.tool,
    imageUrl: request.imageUrl,
    simulated: true,
    message: describe(request),
  };
}

export function upscaledSize(
  size: { width: number; height: number } | null,
  factor: UpscaleFactor
): { width: number; height: number } | null {
  return size ? { width: size.width * factor, height: size.height * factor } : null;
}
