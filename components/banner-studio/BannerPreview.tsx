"use client";

import { useEffect, useRef } from "react";
import { findPreset, type BannerDocument } from "@/lib/bannerStudio";
import { renderBanner } from "@/lib/bannerRender";
import { BANNER_FONT_FAMILY } from "./fonts";

interface BannerPreviewProps {
  doc: BannerDocument;
  /** Максимальная ширина миниатюры в CSS px; уже — если не помещается в контейнер. */
  width: number;
  image?: HTMLImageElement | null;
  /** Меняется после загрузки шрифтов, чтобы перерисовать миниатюру. */
  fontsVersion: number;
  className?: string;
}

export function BannerPreview({ doc, width, image = null, fontsVersion, className }: BannerPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const preset = findPreset(doc.presetId);
  const height = Math.round((width * preset.height) / preset.width);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const scale = (width / preset.width) * dpr;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    renderBanner(ctx, doc, { image, fontFamily: BANNER_FONT_FAMILY });
  }, [doc, image, fontsVersion, width, height, preset.width]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      style={{ width: "100%", maxWidth: width, aspectRatio: `${preset.width} / ${preset.height}` }}
      className={className}
    />
  );
}
