"use client";

import { useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from "react";

export interface MaskCanvasHandle {
  clear: () => void;
  /** Ч/б маска в разрешении исходной картинки: белое — область для генерации. */
  exportMask: () => string | null;
}

interface MaskCanvasProps {
  ref?: Ref<MaskCanvasHandle>;
  width: number;
  height: number;
  /** Диаметр кисти в экранных пикселях. */
  brushSize: number;
  disabled?: boolean;
  onMaskChange: (hasMask: boolean) => void;
}

const STROKE_COLOR = "#8b5cf6";

export function MaskCanvas({
  ref,
  width,
  height,
  brushSize,
  disabled = false,
  onMaskChange,
}: MaskCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

  useImperativeHandle(ref, () => ({
    clear() {
      const canvas = canvasRef.current;
      canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
      onMaskChange(false);
    },
    exportMask() {
      const canvas = canvasRef.current;
      if (!canvas) return null;

      const strokes = document.createElement("canvas");
      strokes.width = canvas.width;
      strokes.height = canvas.height;
      const strokesCtx = strokes.getContext("2d");
      if (!strokesCtx) return null;
      strokesCtx.drawImage(canvas, 0, 0);
      strokesCtx.globalCompositeOperation = "source-in";
      strokesCtx.fillStyle = "#fff";
      strokesCtx.fillRect(0, 0, strokes.width, strokes.height);

      const mask = document.createElement("canvas");
      mask.width = canvas.width;
      mask.height = canvas.height;
      const maskCtx = mask.getContext("2d");
      if (!maskCtx) return null;
      maskCtx.fillStyle = "#000";
      maskCtx.fillRect(0, 0, mask.width, mask.height);
      maskCtx.drawImage(strokes, 0, 0);
      return mask.toDataURL("image/png");
    },
  }));

  const toCanvasPoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * canvas.width) / rect.width,
      y: ((event.clientY - rect.top) * canvas.height) / rect.height,
      scale: canvas.width / rect.width,
      cssX: event.clientX - rect.left,
      cssY: event.clientY - rect.top,
    };
  };

  const drawTo = (event: PointerEvent<HTMLCanvasElement>) => {
    const ctx = event.currentTarget.getContext("2d");
    if (!ctx) return;
    const point = toCanvasPoint(event);
    const from = lastPoint.current ?? point;

    ctx.strokeStyle = STROKE_COLOR;
    ctx.lineWidth = brushSize * point.scale;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();

    lastPoint.current = point;
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        aria-label="Inpainting mask — paint over the area to regenerate"
        onPointerDown={(event) => {
          if (disabled) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          lastPoint.current = null;
          drawTo(event);
          onMaskChange(true);
        }}
        onPointerMove={(event) => {
          const point = toCanvasPoint(event);
          setCursor({ x: point.cssX, y: point.cssY });
          if (!disabled && event.buttons === 1) drawTo(event);
        }}
        onPointerUp={() => {
          lastPoint.current = null;
        }}
        onPointerLeave={() => setCursor(null)}
        className={`absolute inset-0 h-full w-full touch-none opacity-50 ${
          disabled ? "cursor-not-allowed" : "cursor-none"
        }`}
      />
      {cursor && !disabled && (
        <span
          className="pointer-events-none absolute rounded-full border border-white/80 shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
          style={{
            width: brushSize,
            height: brushSize,
            left: cursor.x - brushSize / 2,
            top: cursor.y - brushSize / 2,
          }}
        />
      )}
    </>
  );
}
