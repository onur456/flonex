"use client";

import { useState } from "react";
import { Image as ImageIcon } from "lucide-react";

interface VariantImageProps {
  src: string | null;
  alt: string;
  compact?: boolean;
}

export function VariantImage({ src, alt, compact = false }: VariantImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-1.5 bg-slate-900 text-slate-600">
        <ImageIcon className={compact ? "w-4 h-4" : "w-6 h-6"} />
        {!compact && <span className="text-[10px]">{src ? "Image unavailable" : "No image"}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className="h-full w-full object-cover"
    />
  );
}
