"use client";

import { BANNER_PRESETS, type BannerPresetId } from "@/lib/bannerStudio";

interface PresetPickerProps {
  value: BannerPresetId;
  onChange: (id: BannerPresetId) => void;
}

export function PresetPicker({ value, onChange }: PresetPickerProps) {
  return (
    <div className="space-y-1.5">
      {BANNER_PRESETS.map((preset) => {
        const active = preset.id === value;
        const longSide = Math.max(preset.width, preset.height);
        return (
          <button
            key={preset.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(preset.id)}
            className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
              active
                ? "border-violet-500/40 bg-gradient-to-r from-violet-600/30 via-indigo-600/30 to-purple-600/30 text-white"
                : "border-transparent text-slate-400 hover:border-violet-500/20 hover:bg-white/[0.05] hover:text-slate-200"
            }`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center">
              <span
                className={`block rounded-[3px] border-2 ${active ? "border-violet-300" : "border-slate-500"}`}
                style={{ width: (preset.width / longSide) * 28, height: (preset.height / longSide) * 28 }}
              />
            </span>
            <span className="min-w-0">
              <span className="flex items-baseline gap-1.5">
                <span className="truncate text-sm font-medium">{preset.label}</span>
                <span className="text-[11px] tabular-nums text-slate-500">{preset.ratio}</span>
              </span>
              <span className="block truncate text-[11px] tabular-nums text-slate-500">
                {preset.width} × {preset.height} · {preset.usage}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
