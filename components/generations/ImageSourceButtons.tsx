"use client";

import { useRef } from "react";
import { Images, MonitorUp } from "lucide-react";

interface ImageSourceButtonsProps {
  onFile: (file: File) => void;
  onChooseGeneration: () => void;
  disabled?: boolean;
  /** `hero` — крупные кнопки для пустого холста, `compact` — в ленту превью. */
  variant?: "hero" | "compact";
}

const VARIANT_CLASS = {
  hero: "gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm",
  compact: "h-16 gap-2 rounded-xl px-3 text-[11px] leading-tight",
} as const;

export function ImageSourceButtons({ onFile, onChooseGeneration, disabled, variant = "compact" }: ImageSourceButtonsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const sizing = VARIANT_CLASS[variant];
  const icon = variant === "hero" ? "h-4 w-4" : "h-4 w-4 shrink-0";

  return (
    <div className={`flex shrink-0 items-stretch gap-2 ${variant === "hero" ? "justify-center" : ""}`}>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        className={`inline-flex items-center border border-violet-900/40 bg-slate-950/60 font-medium text-slate-300 transition hover:border-violet-500/40 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 ${sizing}`}
      >
        <MonitorUp className={icon} />
        Upload from PC
      </button>
      <button
        type="button"
        onClick={onChooseGeneration}
        disabled={disabled}
        className={`inline-flex items-center border border-violet-500/40 bg-gradient-to-r from-violet-600/30 via-indigo-600/25 to-fuchsia-600/30 font-semibold text-violet-100 shadow-[0_0_20px_rgba(124,58,237,0.2)] transition hover:border-violet-400/70 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none ${sizing}`}
      >
        <Images className={icon} />
        <span className="text-left">
          Choose from
          {variant === "compact" ? <br /> : " "}
          FLONEX Generations
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file && file.type.startsWith("image/")) onFile(file);
        }}
      />
    </div>
  );
}
