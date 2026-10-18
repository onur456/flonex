"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Loader2 } from "lucide-react";
import type { CanvasImage, CanvasTool } from "@/lib/canvasEditor";
import { MaskCanvas, type MaskCanvasHandle } from "./MaskCanvas";

interface Size {
  width: number;
  height: number;
}

interface CanvasStageProps {
  image: CanvasImage | null;
  naturalSize: Size | null;
  onNaturalSize: (size: Size) => void;
  activeTool: CanvasTool;
  brushSize: number;
  maskRef: Ref<MaskCanvasHandle>;
  onMaskChange: (hasMask: boolean) => void;
  runningLabel: string | null;
  /** Кнопки выбора изображения на пустом холсте. */
  emptyActions?: ReactNode;
}

const CHECKERBOARD = {
  backgroundImage:
    "conic-gradient(#111827 25%, #0b0f19 0 50%, #111827 0 75%, #0b0f19 0)",
  backgroundSize: "24px 24px",
};

function fitInside(content: Size, box: Size): Size {
  const scale = Math.min(box.width / content.width, box.height / content.height, 1);
  return {
    width: Math.floor(content.width * scale),
    height: Math.floor(content.height * scale),
  };
}

export function CanvasStage({
  image,
  naturalSize,
  onNaturalSize,
  activeTool,
  brushSize,
  maskRef,
  onMaskChange,
  runningLabel,
  emptyActions,
}: CanvasStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<Size | null>(null);

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setStageSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const displaySize = naturalSize && stageSize ? fitInside(naturalSize, stageSize) : null;

  return (
    <div
      className="relative flex-1 min-h-0 rounded-2xl border border-violet-900/30 overflow-hidden"
      style={CHECKERBOARD}
    >
      <div ref={stageRef} className="absolute inset-6 flex items-center justify-center">
        {!image ? (
          <div className="flex flex-col items-center gap-2 text-center text-slate-500">
            <div className="h-12 w-12 rounded-full bg-slate-800/80 border border-slate-700/50 flex items-center justify-center">
              <ImagePlus className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-300">No image selected</p>
            <p className="text-xs">Upload a product photo or choose one of your FLONEX generations</p>
            {emptyActions && <div className="mt-3">{emptyActions}</div>}
          </div>
        ) : (
          <div
            className="relative shadow-2xl shadow-black/50"
            style={displaySize ?? { width: 0, height: 0 }}
          >
            <img
              key={image.url}
              src={image.url}
              alt={image.label}
              draggable={false}
              onLoad={(event) =>
                onNaturalSize({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
              className={`block h-full w-full select-none object-contain ${displaySize ? "" : "opacity-0"}`}
            />
            {naturalSize && (
              <div className={`absolute inset-0 ${activeTool === "inpaint" ? "" : "hidden"}`}>
                <MaskCanvas
                  key={image.url}
                  ref={maskRef}
                  width={naturalSize.width}
                  height={naturalSize.height}
                  brushSize={brushSize}
                  disabled={Boolean(runningLabel)}
                  onMaskChange={onMaskChange}
                />
              </div>
            )}
          </div>
        )}
      </div>

      <AnimatePresence>
        {runningLabel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px]"
          >
            <div className="flex items-center gap-2.5 rounded-xl border border-violet-500/30 bg-[#0b0f19]/90 px-4 py-2.5 text-sm text-slate-200 shadow-[0_0_25px_rgba(124,58,237,0.3)]">
              <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
              {runningLabel}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
