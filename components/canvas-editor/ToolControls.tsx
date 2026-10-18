"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Eraser, Loader2, Sparkles } from "lucide-react";
import {
  BRUSH_SIZE,
  UPSCALE_FACTORS,
  upscaledSize,
  type CanvasToolMeta,
  type CanvasToolResult,
  type UpscaleFactor,
} from "@/lib/canvasEditor";

export interface ToolSettings {
  brushSize: number;
  inpaintPrompt: string;
  upscaleFactor: UpscaleFactor;
  swapTarget: string;
  swapReplacement: string;
}

interface ToolControlsProps {
  tool: CanvasToolMeta;
  settings: ToolSettings;
  onSettingsChange: (patch: Partial<ToolSettings>) => void;
  naturalSize: { width: number; height: number } | null;
  hasImage: boolean;
  hasMask: boolean;
  onClearMask: () => void;
  isRunning: boolean;
  onRun: () => void;
  result: CanvasToolResult | null;
  error: string | null;
}

const inputClass =
  "w-full rounded-xl border border-violet-900/30 bg-slate-950/60 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-violet-500/50 disabled:opacity-60";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        {hint && <span className="text-[11px] tabular-nums text-slate-500">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function formatSize(size: { width: number; height: number } | null): string {
  return size ? `${size.width} × ${size.height}` : "—";
}

/** Причина, по которой запуск недоступен, или null. */
function blockedReason(props: ToolControlsProps): string | null {
  const { tool, settings, hasImage, hasMask } = props;
  if (!hasImage) return "Select an image first";
  if (tool.id === "inpaint") {
    if (!hasMask) return "Paint over the area to regenerate";
    if (!settings.inpaintPrompt.trim()) return "Describe what should appear there";
  }
  if (tool.id === "object-swap" && (!settings.swapTarget.trim() || !settings.swapReplacement.trim())) {
    return "Fill in both objects";
  }
  return null;
}

export function ToolControls(props: ToolControlsProps) {
  const { tool, settings, onSettingsChange, naturalSize, hasMask, onClearMask, isRunning, onRun, result, error } =
    props;
  const blocked = blockedReason(props);

  return (
    <div className="flex h-full flex-col gap-5">
      <div>
        <h3 className="text-sm font-semibold text-slate-100">{tool.title}</h3>
        <p className="mt-1 text-xs text-slate-400">{tool.description}</p>
      </div>

      <div className="space-y-4">
        {tool.id === "remove-bg" && (
          <p className="rounded-xl border border-violet-900/30 bg-slate-950/40 p-3 text-[11px] leading-relaxed text-slate-400">
            The product is detected automatically. The result keeps full resolution with a
            transparent background, ready for marketplace listings.
          </p>
        )}

        {tool.id === "inpaint" && (
          <>
            <Field label="Brush size" hint={`${settings.brushSize}px`}>
              <input
                type="range"
                min={BRUSH_SIZE.min}
                max={BRUSH_SIZE.max}
                value={settings.brushSize}
                onChange={(event) => onSettingsChange({ brushSize: Number(event.target.value) })}
                className="w-full accent-violet-500"
              />
            </Field>
            <button
              type="button"
              onClick={onClearMask}
              disabled={!hasMask || isRunning}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-40"
            >
              <Eraser className="w-3.5 h-3.5" />
              Clear mask
            </button>
            <Field label="Prompt">
              <textarea
                value={settings.inpaintPrompt}
                onChange={(event) => onSettingsChange({ inpaintPrompt: event.target.value })}
                rows={4}
                disabled={isRunning}
                placeholder="e.g. marble surface with soft shadow"
                className={inputClass}
              />
            </Field>
          </>
        )}

        {tool.id === "upscale" && (
          <>
            <Field label="Upscale multiplier">
              <div className="grid grid-cols-2 gap-2">
                {UPSCALE_FACTORS.map((factor) => {
                  const active = settings.upscaleFactor === factor;
                  return (
                    <button
                      key={factor}
                      type="button"
                      aria-pressed={active}
                      disabled={isRunning}
                      onClick={() => onSettingsChange({ upscaleFactor: factor })}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-semibold tabular-nums transition ${
                        active
                          ? "border-violet-500/40 bg-gradient-to-r from-violet-600/30 via-indigo-600/30 to-purple-600/30 text-white"
                          : "border-violet-900/30 bg-slate-950/40 text-slate-300 hover:border-violet-500/20 hover:bg-white/[0.05]"
                      }`}
                    >
                      ×{factor}
                    </button>
                  );
                })}
              </div>
            </Field>
            <dl className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
                <dt className="text-slate-500">Current</dt>
                <dd className="font-semibold tabular-nums text-slate-200">{formatSize(naturalSize)}</dd>
              </div>
              <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
                <dt className="text-slate-500">Output</dt>
                <dd className="font-semibold tabular-nums text-slate-200">
                  {formatSize(upscaledSize(naturalSize, settings.upscaleFactor))}
                </dd>
              </div>
            </dl>
          </>
        )}

        {tool.id === "object-swap" && (
          <>
            <Field label="Object to replace">
              <input
                value={settings.swapTarget}
                onChange={(event) => onSettingsChange({ swapTarget: event.target.value })}
                disabled={isRunning}
                placeholder="e.g. wooden table"
                className={inputClass}
              />
            </Field>
            <Field label="Replace with">
              <input
                value={settings.swapReplacement}
                onChange={(event) => onSettingsChange({ swapReplacement: event.target.value })}
                disabled={isRunning}
                placeholder="e.g. white marble counter"
                className={inputClass}
              />
            </Field>
          </>
        )}
      </div>

      <div className="mt-auto space-y-3">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
            <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
            <p className="text-xs text-rose-200 break-words">{error}</p>
          </div>
        )}
        {result && !error && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div className="min-w-0 text-xs">
              <p className="text-emerald-200 break-words">{result.message}</p>
              {result.simulated && (
                <p className="mt-0.5 text-[11px] text-emerald-200/60">Simulated — API not connected yet</p>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onRun}
          disabled={Boolean(blocked) || isRunning}
          title={blocked ?? undefined}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 via-indigo-500 to-fuchsia-500 shadow-[0_0_25px_rgba(124,58,237,0.3)] transition hover:opacity-95 disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed"
        >
          {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          {tool.actionLabel}
        </button>
        {blocked && !isRunning && <p className="text-center text-[11px] text-slate-500">{blocked}</p>}
      </div>
    </div>
  );
}
