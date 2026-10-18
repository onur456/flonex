"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Loader2, Maximize2, Paintbrush, Replace, Scissors, type LucideIcon } from "lucide-react";
import { GenerationPickerModal } from "@/components/generations/GenerationPickerModal";
import { ImageSourceButtons } from "@/components/generations/ImageSourceButtons";
import { GlassTabButton, GLASS_TAB_GROUP } from "@/components/ui/GlassTabButton";
import {
  BRUSH_SIZE,
  CANVAS_TOOLS,
  runCanvasTool,
  type CanvasImage,
  type CanvasTool,
  type CanvasToolRequest,
  type CanvasToolResult,
} from "@/lib/canvasEditor";
import { fetchGenerationAssets, type GenerationAsset } from "@/lib/generations";
import { CanvasStage } from "./CanvasStage";
import type { MaskCanvasHandle } from "./MaskCanvas";
import { ToolControls, type ToolSettings } from "./ToolControls";

const TOOL_ICONS: Record<CanvasTool, LucideIcon> = {
  "remove-bg": Scissors,
  inpaint: Paintbrush,
  upscale: Maximize2,
  "object-swap": Replace,
};

const RUNNING_LABEL: Record<CanvasTool, string> = {
  "remove-bg": "Removing background...",
  inpaint: "Generating fill...",
  upscale: "Upscaling...",
  "object-swap": "Swapping object...",
};

const INITIAL_SETTINGS: ToolSettings = {
  brushSize: BRUSH_SIZE.default,
  inpaintPrompt: "",
  upscaleFactor: 2,
  swapTarget: "",
  swapReplacement: "",
};

export function CanvasEditorView() {
  const [generations, setGenerations] = useState<GenerationAsset[]>([]);
  const [isLoadingImages, setIsLoadingImages] = useState(true);
  const [image, setImage] = useState<CanvasImage | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);

  const [activeTool, setActiveTool] = useState<CanvasTool>("remove-bg");
  const [settings, setSettings] = useState<ToolSettings>(INITIAL_SETTINGS);
  const [hasMask, setHasMask] = useState(false);

  const [runningTool, setRunningTool] = useState<CanvasTool | null>(null);
  const [result, setResult] = useState<CanvasToolResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const maskRef = useRef<MaskCanvasHandle>(null);
  const abortRef = useRef<AbortController | null>(null);
  const uploadUrlRef = useRef<string | null>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const closePicker = useCallback(() => setIsPickerOpen(false), []);

  useEffect(() => {
    let cancelled = false;
    fetchGenerationAssets(24)
      .then((assets) => {
        if (cancelled) return;
        const images = assets.filter((asset) => asset.type === "image");
        setGenerations(images);
        setImage((current) =>
          current ?? (images[0] ? { url: images[0].url, label: images[0].productName ?? "Generation", source: "generation" } : null)
        );
      })
      .catch(() => {
        if (!cancelled) setGenerations([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingImages(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (uploadUrlRef.current) URL.revokeObjectURL(uploadUrlRef.current);
    },
    []
  );

  const selectImage = (next: CanvasImage) => {
    if (next.url === image?.url) return;
    setImage(next);
    setNaturalSize(null);
    setHasMask(false);
    setResult(null);
    setError(null);
  };

  const handleUpload = (file: File) => {
    if (uploadUrlRef.current) URL.revokeObjectURL(uploadUrlRef.current);
    const url = URL.createObjectURL(file);
    uploadUrlRef.current = url;
    selectImage({ url, label: file.name, source: "upload" });
  };

  const handlePickGeneration = (asset: GenerationAsset) => {
    setGenerations((current) => (current.some((item) => item.id === asset.id) ? current : [asset, ...current]));
    selectImage({ url: asset.url, label: asset.productName ?? "Generation", source: "generation" });
    setIsPickerOpen(false);
  };

  const imageSourceProps = {
    onFile: handleUpload,
    onChooseGeneration: () => setIsPickerOpen(true),
    disabled: runningTool !== null,
  };

  const updateSettings = useCallback((patch: Partial<ToolSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const buildRequest = (): CanvasToolRequest | null => {
    if (!image) return null;
    switch (activeTool) {
      case "remove-bg":
        return { tool: "remove-bg", imageUrl: image.url };
      case "upscale":
        return { tool: "upscale", imageUrl: image.url, factor: settings.upscaleFactor };
      case "object-swap":
        return {
          tool: "object-swap",
          imageUrl: image.url,
          target: settings.swapTarget.trim(),
          replacement: settings.swapReplacement.trim(),
        };
      case "inpaint": {
        const maskDataUrl = maskRef.current?.exportMask();
        if (!maskDataUrl) return null;
        return {
          tool: "inpaint",
          imageUrl: image.url,
          maskDataUrl,
          prompt: settings.inpaintPrompt.trim(),
        };
      }
    }
  };

  const handleRun = async () => {
    const request = buildRequest();
    if (!request) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setRunningTool(request.tool);
    setResult(null);
    setError(null);

    try {
      const next = await runCanvasTool(request, controller.signal);
      setResult(next);
      if (next.imageUrl !== request.imageUrl) {
        setImage((current) => (current ? { ...current, url: next.imageUrl } : current));
        setNaturalSize(null);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : "Tool failed");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setRunningTool(null);
      }
    }
  };

  const tool = CANVAS_TOOLS.find((item) => item.id === activeTool) ?? CANVAS_TOOLS[0];
  const isRunning = runningTool !== null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-[calc(100vh-4rem)] min-h-[560px] gap-4 p-6">
        <aside className="w-60 shrink-0 flex flex-col gap-3">
          <p className="px-1 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Tools</p>
          <nav className={`${GLASS_TAB_GROUP} space-y-1 p-1`}>
            {CANVAS_TOOLS.map((item, index) => {
              const Icon = TOOL_ICONS[item.id];
              return (
                <GlassTabButton
                  key={item.id}
                  active={activeTool === item.id}
                  layoutId="canvasToolActive"
                  stretch
                  disabled={isRunning}
                  onClick={() => {
                    setActiveTool(item.id);
                    setResult(null);
                    setError(null);
                  }}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-left">
                    <span className="mr-1 tabular-nums text-slate-500">{index + 1}.</span>
                    {item.title}
                  </span>
                </GlassTabButton>
              );
            })}
          </nav>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col gap-3">
          <CanvasStage
            image={image}
            naturalSize={naturalSize}
            onNaturalSize={setNaturalSize}
            activeTool={activeTool}
            brushSize={settings.brushSize}
            maskRef={maskRef}
            onMaskChange={setHasMask}
            runningLabel={runningTool ? RUNNING_LABEL[runningTool] : null}
            emptyActions={<ImageSourceButtons variant="hero" {...imageSourceProps} />}
          />

          <div className="flex shrink-0 items-center gap-2 overflow-x-auto pb-1 [scrollbar-color:#4c1d95_transparent] [scrollbar-width:thin]">
            <ImageSourceButtons {...imageSourceProps} />
            <span className="mx-1 h-10 w-px shrink-0 bg-violet-900/40" aria-hidden />

            {image?.source === "upload" && (
              <button
                type="button"
                className="h-16 w-16 shrink-0 rounded-xl overflow-hidden border border-violet-500 ring-2 ring-violet-500/30"
                title={image.label}
              >
                <img src={image.url} alt={image.label} className="h-full w-full object-cover" />
              </button>
            )}

            {isLoadingImages ? (
              <span className="inline-flex items-center gap-1.5 px-2 text-[11px] text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading generations...
              </span>
            ) : generations.length === 0 ? (
              image?.source !== "upload" && (
                <span className="px-2 text-[11px] text-slate-500">
                  No generations yet — upload a product photo to start editing.
                </span>
              )
            ) : (
              generations.map((asset) => {
                const selected = image?.url === asset.url;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() =>
                      selectImage({ url: asset.url, label: asset.productName ?? "Generation", source: "generation" })
                    }
                    title={asset.productName ?? undefined}
                    className={`h-16 w-16 shrink-0 rounded-xl overflow-hidden border bg-slate-950 transition disabled:opacity-40 ${
                      selected
                        ? "border-violet-500 ring-2 ring-violet-500/30"
                        : "border-violet-900/30 hover:border-violet-500/40"
                    }`}
                  >
                    <img src={asset.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  </button>
                );
              })
            )}
          </div>
        </section>

        <aside className={`${GLASS_TAB_GROUP} w-72 shrink-0 overflow-y-auto p-5`}>
          <ToolControls
            tool={tool}
            settings={settings}
            onSettingsChange={updateSettings}
            naturalSize={naturalSize}
            hasImage={Boolean(image)}
            hasMask={hasMask}
            onClearMask={() => maskRef.current?.clear()}
            isRunning={isRunning}
            onRun={handleRun}
            result={result}
            error={error}
          />
        </aside>
      </div>
      <GenerationPickerModal
        open={isPickerOpen}
        onClose={closePicker}
        onSelect={handlePickGeneration}
        selectedUrl={image?.url}
      />
    </MotionConfig>
  );
}
