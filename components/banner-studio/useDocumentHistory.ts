"use client";

import { useCallback, useState } from "react";
import type { BannerDocument } from "@/lib/bannerStudio";

const HISTORY_LIMIT = 60;
/** Правки с одним ключом в пределах этого окна (перетаскивание, слайдер) — один шаг отмены. */
const COALESCE_MS = 800;

interface HistoryState {
  doc: BannerDocument;
  past: BannerDocument[];
  future: BannerDocument[];
  lastKey: string | null;
  lastAt: number;
}

export type DocumentUpdater = (doc: BannerDocument) => BannerDocument;

export function useDocumentHistory(initial: BannerDocument) {
  const [state, setState] = useState<HistoryState>(() => ({
    doc: initial,
    past: [],
    future: [],
    lastKey: null,
    lastAt: 0,
  }));

  const update = useCallback((updater: DocumentUpdater, key?: string) => {
    const now = Date.now();
    setState((prev) => {
      const next = updater(prev.doc);
      if (next === prev.doc) return prev;
      const coalesce = key !== undefined && key === prev.lastKey && now - prev.lastAt < COALESCE_MS;
      return {
        doc: next,
        past: coalesce ? prev.past : [...prev.past, prev.doc].slice(-HISTORY_LIMIT),
        future: [],
        lastKey: key ?? null,
        lastAt: now,
      };
    });
  }, []);

  const undo = useCallback(() => {
    setState((prev) => {
      const previous = prev.past.at(-1);
      if (!previous) return prev;
      return { doc: previous, past: prev.past.slice(0, -1), future: [prev.doc, ...prev.future], lastKey: null, lastAt: 0 };
    });
  }, []);

  const redo = useCallback(() => {
    setState((prev) => {
      const [next, ...rest] = prev.future;
      if (!next) return prev;
      return { doc: next, past: [...prev.past, prev.doc], future: rest, lastKey: null, lastAt: 0 };
    });
  }, []);

  return {
    doc: state.doc,
    update,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
