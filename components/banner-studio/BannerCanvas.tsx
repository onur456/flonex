"use client";

import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from "react";
import {
  LIBRARY_DRAG_TYPE,
  clamp01,
  decodeLibraryItem,
  elementSizeRange,
  findPreset,
  type BannerDocument,
  type LibraryItemRef,
} from "@/lib/bannerStudio";
import { hitTest, renderBanner, selectionCorners, type ElementBox } from "@/lib/bannerRender";
import { BANNER_FONT_FAMILY } from "./fonts";

interface Size {
  width: number;
  height: number;
}

interface BannerCanvasProps {
  doc: BannerDocument;
  image: HTMLImageElement | null;
  selectedId: string | null;
  /** Меняется после загрузки шрифтов, чтобы перерисовать холст. */
  fontsVersion: number;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, size: number) => void;
  onDropItem: (ref: LibraryItemRef, x: number, y: number) => void;
}

type DragState =
  | { mode: "move"; id: string; offsetX: number; offsetY: number }
  | {
      mode: "resize";
      id: string;
      centerX: number;
      centerY: number;
      startDistance: number;
      startSize: number;
      min: number;
      max: number;
    };

/** Радиус захвата уголка рамки, в экранных px. */
const HANDLE_GRAB = 9;
/** Курсоры для уголков в порядке selectionCorners: ↖ ↗ ↙ ↘. */
const CORNER_CURSORS = ["nwse-resize", "nesw-resize", "nesw-resize", "nwse-resize"];

const CHECKERBOARD = {
  backgroundImage: "conic-gradient(#111827 25%, #0b0f19 0 50%, #111827 0 75%, #0b0f19 0)",
  backgroundSize: "24px 24px",
};

function fitInside(content: Size, box: Size): Size {
  const scale = Math.min(box.width / content.width, box.height / content.height, 1);
  return { width: Math.floor(content.width * scale), height: Math.floor(content.height * scale) };
}

export function BannerCanvas({
  doc,
  image,
  selectedId,
  fontsVersion,
  onSelect,
  onMove,
  onResize,
  onDropItem,
}: BannerCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxesRef = useRef<ElementBox[]>([]);
  const dragRef = useRef<DragState | null>(null);
  const [stageSize, setStageSize] = useState<Size | null>(null);
  const [isDropTarget, setIsDropTarget] = useState(false);

  const preset = findPreset(doc.presetId);
  const displaySize = stageSize ? fitInside(preset, stageSize) : null;
  const displayWidth = displaySize?.width ?? 0;
  const displayHeight = displaySize?.height ?? 0;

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

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !displayWidth) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(displayWidth * dpr);
    canvas.height = Math.round(displayHeight * dpr);
    const scale = (displayWidth / preset.width) * dpr;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    boxesRef.current = renderBanner(ctx, doc, {
      image,
      fontFamily: BANNER_FONT_FAMILY,
      selectedId,
      pixelSize: dpr / scale,
    });
  }, [doc, image, selectedId, fontsVersion, displayWidth, displayHeight, preset.width]);

  const toBannerPoint = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * preset.width,
      y: ((clientY - rect.top) / rect.height) * preset.height,
    };
  };

  /** Banner px на один экранный px. */
  const pixelSize = displayWidth ? preset.width / displayWidth : 0;
  const tolerance = 6 * pixelSize;

  /** Индекс уголка выделенного слоя под точкой или -1. */
  const cornerAt = (x: number, y: number): number => {
    const box = selectedId ? boxesRef.current.find((item) => item.id === selectedId) : undefined;
    if (!box) return -1;
    const grab = HANDLE_GRAB * pixelSize;
    return selectionCorners(box, pixelSize).findIndex(([cx, cy]) => Math.abs(x - cx) <= grab && Math.abs(y - cy) <= grab);
  };

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = toBannerPoint(event.clientX, event.clientY);
    const selected = selectedId ? doc.elements.find((el) => el.id === selectedId) : undefined;
    if (selected && cornerAt(point.x, point.y) !== -1) {
      const centerX = selected.x * preset.width;
      const centerY = selected.y * preset.height;
      const range = elementSizeRange(selected);
      dragRef.current = {
        mode: "resize",
        id: selected.id,
        centerX,
        centerY,
        startDistance: Math.max(1, Math.hypot(point.x - centerX, point.y - centerY)),
        startSize: selected.size,
        min: range.min,
        max: range.max,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }

    const hit = hitTest(boxesRef.current, point.x, point.y, tolerance);
    const element = hit ? doc.elements.find((el) => el.id === hit.id) : undefined;
    if (!element) {
      onSelect(null);
      return;
    }
    onSelect(element.id);
    dragRef.current = {
      mode: "move",
      id: element.id,
      offsetX: point.x - element.x * preset.width,
      offsetY: point.y - element.y * preset.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = toBannerPoint(event.clientX, event.clientY);
    const drag = dragRef.current;
    if (drag?.mode === "move") {
      onMove(
        drag.id,
        clamp01((point.x - drag.offsetX) / preset.width),
        clamp01((point.y - drag.offsetY) / preset.height)
      );
      return;
    }
    if (drag?.mode === "resize") {
      const distance = Math.hypot(point.x - drag.centerX, point.y - drag.centerY);
      const size = (drag.startSize * distance) / drag.startDistance;
      onResize(drag.id, Math.round(Math.min(drag.max, Math.max(drag.min, size)) * 10) / 10);
      return;
    }
    const corner = cornerAt(point.x, point.y);
    event.currentTarget.style.cursor =
      corner !== -1 ? CORNER_CURSORS[corner] : hitTest(boxesRef.current, point.x, point.y, tolerance) ? "move" : "default";
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes(LIBRARY_DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setIsDropTarget(true);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    setIsDropTarget(false);
    const ref = decodeLibraryItem(event.dataTransfer.getData(LIBRARY_DRAG_TYPE));
    if (!ref || !canvasRef.current) return;
    event.preventDefault();
    const point = toBannerPoint(event.clientX, event.clientY);
    onDropItem(ref, clamp01(point.x / preset.width), clamp01(point.y / preset.height));
  };

  return (
    <div
      className="relative flex-1 min-h-0 rounded-2xl border border-violet-900/30 overflow-hidden"
      style={CHECKERBOARD}
    >
      <div
        ref={stageRef}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDropTarget(false)}
        onDrop={handleDrop}
        className="absolute inset-6 flex items-center justify-center"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          aria-label={`${preset.label} banner canvas`}
          style={{ width: displayWidth, height: displayHeight }}
          className={`block touch-none shadow-2xl shadow-black/50 ring-1 ring-white/10 transition-[outline-color] outline outline-2 outline-offset-4 ${
            isDropTarget ? "outline-violet-400/80" : "outline-transparent"
          }`}
        />
      </div>
    </div>
  );
}
