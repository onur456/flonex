"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Check, ImageOff, RefreshCw, Search, X } from "lucide-react";
import { fetchGenerationAssets, type GenerationAsset } from "@/lib/generations";

const PICKER_LIMIT = 60;

interface GenerationPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: GenerationAsset) => void;
  /** URL текущего изображения — отмечается в сетке. */
  selectedUrl?: string | null;
}

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; assets: GenerationAsset[] };

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

function loadImages(): Promise<LoadState> {
  return fetchGenerationAssets(PICKER_LIMIT).then(
    (assets) => ({
      status: "ready",
      assets: assets.filter((asset) => asset.assetType === "photo" || asset.assetType === "banner"),
    }),
    (err: unknown) => ({ status: "error", message: err instanceof Error ? err.message : "Could not load generations" })
  );
}

function PickerBody({ onClose, onSelect, selectedUrl }: Omit<GenerationPickerModalProps, "open">) {
  const titleId = useId();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    loadImages().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    searchRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const reload = useCallback(() => {
    setState({ status: "loading" });
    loadImages().then(setState);
  }, []);

  const needle = query.trim().toLowerCase();
  const visible =
    state.status === "ready"
      ? state.assets.filter((asset) => !needle || (asset.productName ?? "").toLowerCase().includes(needle))
      : [];

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} aria-hidden />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 420, damping: 34 }}
        className="relative flex max-h-[min(80vh,760px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-violet-900/40 bg-[#0b0f19]/95 shadow-[0_0_60px_rgba(124,58,237,0.25)]"
      >
        <header className="flex items-start justify-between gap-4 border-b border-violet-900/30 px-6 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-slate-100">
              FLONEX Generations
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">Pick one of your generated images to edit</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex items-center gap-2 px-6 pt-4">
          <label className="flex flex-1 items-center gap-2 rounded-xl border border-violet-900/30 bg-slate-950/60 px-3 py-2 focus-within:border-violet-500/50">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by product name"
              className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={reload}
            disabled={state.status === "loading"}
            title="Refresh"
            aria-label="Refresh generations"
            className="rounded-xl border border-violet-900/30 bg-slate-950/60 p-2.5 text-slate-400 transition hover:border-violet-500/40 hover:text-slate-200 disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${state.status === "loading" ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 [scrollbar-color:#4c1d95_transparent] [scrollbar-width:thin]">
          {state.status === "loading" && (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5" aria-label="Loading generations">
              {Array.from({ length: 10 }, (_, index) => (
                <div key={index} className="aspect-square animate-pulse rounded-xl bg-slate-800/50" />
              ))}
            </div>
          )}

          {state.status === "error" && (
            <div className="flex flex-col items-center gap-3 py-14 text-center">
              <AlertTriangle className="h-6 w-6 text-rose-400" />
              <p className="max-w-sm text-sm text-slate-300">{state.message}</p>
              <button
                type="button"
                onClick={reload}
                className="rounded-xl border border-violet-500/30 bg-violet-600/15 px-4 py-2 text-xs font-medium text-violet-200 transition hover:bg-violet-600/25"
              >
                Try again
              </button>
            </div>
          )}

          {state.status === "ready" && visible.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-14 text-center text-slate-500">
              <ImageOff className="h-6 w-6" />
              <p className="text-sm font-medium text-slate-300">
                {state.assets.length === 0 ? "No generations yet" : `Nothing matches “${query.trim()}”`}
              </p>
              {state.assets.length === 0 && (
                <p className="text-xs">Create a product photo in Create Content — it will show up here.</p>
              )}
            </div>
          )}

          {visible.length > 0 && (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {visible.map((asset) => {
                const selected = asset.url === selectedUrl;
                const label = asset.productName ?? "Generation";
                return (
                  <li key={asset.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(asset)}
                      aria-pressed={selected}
                      title={label}
                      className={`group relative block aspect-square w-full overflow-hidden rounded-xl border bg-slate-950 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                        selected
                          ? "border-violet-500 ring-2 ring-violet-500/40"
                          : "border-violet-900/30 hover:border-violet-500/60"
                      }`}
                    >
                      <img
                        src={asset.url}
                        alt={label}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2 pb-1.5 pt-6 text-left">
                        <span className="block truncate text-[11px] font-medium text-slate-100">{label}</span>
                        <span className="block text-[10px] tabular-nums text-slate-400">
                          {dateFormat.format(new Date(asset.createdAt))}
                        </span>
                      </span>
                      {selected && (
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-white shadow">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {state.status === "ready" && state.assets.length > 0 && (
          <footer className="border-t border-violet-900/30 px-6 py-3 text-[11px] text-slate-500">
            {state.assets.length} image{state.assets.length === 1 ? "" : "s"} · click one to use it
          </footer>
        )}
      </motion.div>
    </motion.div>
  );
}

const noopSubscribe = () => () => {};

export function GenerationPickerModal({ open, ...props }: GenerationPickerModalProps) {
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
  if (!isClient) return null;
  return createPortal(<AnimatePresence>{open && <PickerBody {...props} />}</AnimatePresence>, document.body);
}
