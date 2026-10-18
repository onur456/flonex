"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, ImageOff, Loader2, Redo2, Undo2 } from "lucide-react";
import { GenerationPickerModal } from "@/components/generations/GenerationPickerModal";
import { ImageSourceButtons } from "@/components/generations/ImageSourceButtons";
import { GLASS_TAB_GROUP } from "@/components/ui/GlassTabButton";
import {
  BADGE_LIBRARY,
  INITIAL_BANNER,
  clamp01,
  createBadge,
  createElementId,
  createLibraryElements,
  createPriceTag,
  createText,
  findPreset,
  type BannerElement,
  type BannerPresetId,
  type LibraryItemRef,
} from "@/lib/bannerStudio";
import { exportBanner, loadBannerFonts, type BannerExportFormat } from "@/lib/bannerRender";
import { applyTemplate, type BannerTemplate } from "@/lib/bannerTemplates";
import type { CanvaImportResult } from "@/lib/canvaClient";
import { fetchGenerationAssets, type GenerationAsset } from "@/lib/generations";
import { CanvaButton, CanvaNoticeBar } from "@/components/canva/CanvaControls";
import { useCanvaBridge, type CanvaReturnEvent } from "@/components/canva/useCanvaBridge";
import { BannerCanvas } from "./BannerCanvas";
import { BANNER_FONT_FAMILY } from "./fonts";
import { InspectorPanel, type DocumentPatch, type ElementPatch } from "./InspectorPanel";
import { StudioSidebar } from "./StudioSidebar";
import { useDocumentHistory } from "./useDocumentHistory";

interface ProductPhoto {
  url: string;
  label: string;
  source: "generation" | "upload";
}

interface LoadedImage {
  url: string;
  image: HTMLImageElement;
  /** false, если хост не отдал CORS-заголовки: показать можно, экспортировать — нет. */
  exportable: boolean;
}

const EXPORT_FORMATS: readonly { id: BannerExportFormat; label: string }[] = [
  { id: "png", label: "PNG" },
  { id: "jpeg", label: "JPG" },
];

const NUDGE = { small: 0.005, large: 0.02 };

function useLoadedImage(url: string | null): LoadedImage | null {
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const isLocal = url.startsWith("blob:") || url.startsWith("data:");
    const load = (withCors: boolean) => {
      const image = new Image();
      if (withCors) image.crossOrigin = "anonymous";
      image.onload = () => {
        if (!cancelled) setLoaded({ url, image, exportable: withCors || isLocal });
      };
      image.onerror = () => {
        if (!cancelled && withCors) load(false);
      };
      image.src = url;
    };
    load(!isLocal);
    return () => {
      cancelled = true;
    };
  }, [url]);

  return loaded && loaded.url === url ? loaded : null;
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

interface BannerStudioViewProps {
  canvaReturn: CanvaReturnEvent | null;
  onCanvaReturnHandled: () => void;
}

const EXPORT_BLOCKED = "This photo's host blocks canvas export. Download it and use Upload instead.";

export function BannerStudioView({ canvaReturn, onCanvaReturnHandled }: BannerStudioViewProps) {
  const { doc, update: updateDoc, undo, redo, canUndo, canRedo } = useDocumentHistory(INITIAL_BANNER);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fontsVersion, setFontsVersion] = useState(0);

  const [generations, setGenerations] = useState<GenerationAsset[]>([]);
  const [isLoadingImages, setIsLoadingImages] = useState(true);
  const [photo, setPhoto] = useState<ProductPhoto | null>(null);

  const [exportFormat, setExportFormat] = useState<BannerExportFormat>("png");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedName, setExportedName] = useState<string | null>(null);

  const uploadUrlRef = useRef<string | null>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const closePicker = useCallback(() => setIsPickerOpen(false), []);

  const loadedImage = useLoadedImage(photo?.url ?? null);
  const preset = findPreset(doc.presetId);
  const selected = doc.elements.find((el) => el.id === selectedId) ?? null;

  useEffect(() => {
    let cancelled = false;
    loadBannerFonts(BANNER_FONT_FAMILY)
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) setFontsVersion((version) => version + 1);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchGenerationAssets(24)
      .then((assets) => {
        if (cancelled) return;
        const images = assets.filter((asset) => asset.type === "image");
        setGenerations(images);
        setPhoto((current) =>
          current ?? (images[0] ? { url: images[0].url, label: images[0].productName ?? "Generation", source: "generation" } : null)
        );
      })
      .catch(() => {
        if (!cancelled) setGenerations([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingImages(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () => () => {
      if (uploadUrlRef.current) URL.revokeObjectURL(uploadUrlRef.current);
    },
    []
  );

  /** `key` склеивает серию однотипных правок (перетаскивание, слайдер) в один шаг отмены. */
  const updateElements = useCallback(
    (update: (elements: BannerElement[]) => BannerElement[], key?: string) => {
      updateDoc((prev) => ({ ...prev, elements: update(prev.elements) }), key);
      setExportedName(null);
    },
    [updateDoc]
  );

  const moveElement = useCallback(
    (id: string, x: number, y: number) =>
      updateElements((elements) => elements.map((el) => (el.id === id ? { ...el, x, y } : el)), `move:${id}`),
    [updateElements]
  );

  const resizeElement = useCallback(
    (id: string, size: number) =>
      updateElements((elements) => elements.map((el) => (el.id === id ? { ...el, size } : el)), `resize:${id}`),
    [updateElements]
  );

  const addElements = (added: BannerElement[]) => {
    if (added.length === 0) return;
    updateElements((elements) => [...elements, ...added]);
    setSelectedId(added[0].id);
  };

  const addElement = (element: BannerElement) => addElements([element]);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    updateElements((elements) => elements.filter((el) => el.id !== selectedId));
    setSelectedId(null);
  }, [selectedId, updateElements]);

  const duplicateSelected = useCallback(() => {
    const source = doc.elements.find((el) => el.id === selectedId);
    if (!source) return;
    const copy = { ...source, id: createElementId(), x: clamp01(source.x + 0.03), y: clamp01(source.y + 0.03) };
    updateElements((elements) => [...elements, copy]);
    setSelectedId(copy.id);
  }, [doc.elements, selectedId, updateElements]);

  useEffect(() => {
    if (isPickerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (!selectedId) return;
      if (mod && key === "d") {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        deleteSelected();
        return;
      }
      if (event.key === "Escape") {
        setSelectedId(null);
        return;
      }
      const step = event.shiftKey ? NUDGE.large : NUDGE.small;
      const delta: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const move = delta[event.key];
      if (!move) return;
      event.preventDefault();
      updateElements(
        (elements) =>
          elements.map((el) =>
            el.id === selectedId ? { ...el, x: clamp01(el.x + move[0]), y: clamp01(el.y + move[1]) } : el
          ),
        `nudge:${selectedId}`
      );
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPickerOpen, selectedId, deleteSelected, duplicateSelected, updateElements, undo, redo]);

  const changeDocument = (patch: DocumentPatch) => {
    updateDoc((prev) => ({ ...prev, ...patch }), `doc:${Object.keys(patch).join(",")}`);
    setExportedName(null);
  };

  const changePreset = (presetId: BannerPresetId) => {
    updateDoc((prev) => (prev.presetId === presetId ? prev : { ...prev, presetId }));
    setExportedName(null);
    setExportError(null);
  };

  const handleApplyTemplate = (template: BannerTemplate) => {
    updateDoc((prev) => applyTemplate(prev, template));
    setSelectedId(null);
    setExportedName(null);
    setExportError(null);
  };

  const changeSelected = (patch: ElementPatch) => {
    if (!selectedId) return;
    updateElements(
      (elements) => elements.map((el) => (el.id === selectedId ? ({ ...el, ...patch } as BannerElement) : el)),
      `patch:${selectedId}:${Object.keys(patch).join(",")}`
    );
  };

  const cascadeOffset = () => ((doc.elements.length % 5) - 2) * 0.04;

  const addLibraryItem = (ref: LibraryItemRef) => {
    const offset = cascadeOffset();
    addElements(createLibraryElements(ref, 0.5 + offset, 0.5 + offset));
  };

  const dropLibraryItem = (ref: LibraryItemRef, x: number, y: number) => {
    addElements(createLibraryElements(ref, x, y));
  };

  const addDiscountBadge = (percent: number) => {
    const anchor = selected ?? { x: 0.5, y: 0.5 };
    addElement(
      createBadge(
        { ...BADGE_LIBRARY[0], text: `-${percent}% OFF` },
        clamp01(anchor.x + 0.18),
        clamp01(anchor.y - 0.1)
      )
    );
  };

  const bringSelectedToFront = () => {
    if (!selected) return;
    updateElements((elements) => [...elements.filter((el) => el.id !== selected.id), selected]);
  };

  const sendSelectedToBack = () => {
    if (!selected) return;
    updateElements((elements) => [selected, ...elements.filter((el) => el.id !== selected.id)]);
  };

  const selectPhoto = (next: ProductPhoto | null) => {
    setPhoto(next);
    setExportError(null);
    setExportedName(null);
  };

  const handleUpload = (file: File) => {
    if (uploadUrlRef.current) URL.revokeObjectURL(uploadUrlRef.current);
    const url = URL.createObjectURL(file);
    uploadUrlRef.current = url;
    selectPhoto({ url, label: file.name, source: "upload" });
  };

  const handlePickGeneration = (asset: GenerationAsset) => {
    setGenerations((current) => (current.some((item) => item.id === asset.id) ? current : [asset, ...current]));
    selectPhoto({ url: asset.url, label: asset.productName ?? "Generation", source: "generation" });
    setIsPickerOpen(false);
  };

  const isPhotoLoading = Boolean(photo) && !loadedImage;

  const handleCanvaImported = useCallback((result: CanvaImportResult) => {
    setGenerations((current) => [
      {
        id: result.generationId,
        url: result.imageUrl,
        type: "image",
        productName: result.title,
        createdAt: new Date().toISOString(),
      },
      ...current.filter((asset) => asset.id !== result.generationId),
    ]);
  }, []);

  const canva = useCanvaBridge({
    returnEvent: canvaReturn,
    onReturnHandled: onCanvaReturnHandled,
    onImported: handleCanvaImported,
  });

  const renderBannerBlob = (format: BannerExportFormat) =>
    exportBanner(doc, { image: loadedImage?.image ?? null, fontFamily: BANNER_FONT_FAMILY }, format);

  const handleOpenInCanva = () => {
    if (loadedImage && !loadedImage.exportable) {
      setExportError(EXPORT_BLOCKED);
      return;
    }
    setExportError(null);
    const headline = doc.elements.find((el) => el.kind === "text")?.text.split("\n")[0].trim();
    void canva.openInCanva(() => renderBannerBlob("png"), {
      title: `${headline || "FLONEX banner"} · ${preset.label}`,
      width: preset.width,
      height: preset.height,
    });
  };

  const handleExport = async () => {
    setExportError(null);
    setExportedName(null);
    if (loadedImage && !loadedImage.exportable) {
      setExportError(EXPORT_BLOCKED);
      return;
    }

    setIsExporting(true);
    try {
      const blob = await renderBannerBlob(exportFormat);
      const fileName = `flonex-${preset.id}-${preset.width}x${preset.height}.${exportFormat === "png" ? "png" : "jpg"}`;
      downloadBlob(blob, fileName);
      setExportedName(fileName);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] min-h-[600px] gap-4 p-6">
      <StudioSidebar
        doc={doc}
        image={loadedImage?.image ?? null}
        fontsVersion={fontsVersion}
        onApplyTemplate={handleApplyTemplate}
        onAddItem={addLibraryItem}
        onPresetChange={changePreset}
      />

      <section className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex rounded-xl border border-violet-900/30 bg-slate-950/40 p-1">
              <button
                type="button"
                onClick={undo}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={!canRedo}
                title="Redo (Ctrl+Shift+Z)"
                aria-label="Redo"
                className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <Redo2 className="h-4 w-4" />
              </button>
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-100">
                {preset.label} <span className="font-normal text-slate-500">{preset.ratio}</span>
              </p>
              <p className="text-[11px] tabular-nums text-slate-500">
                {preset.width} × {preset.height}px · {doc.elements.length} layers
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {exportError && (
              <span className="inline-flex max-w-xs items-center gap-1.5 text-[11px] text-rose-300" title={exportError}>
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{exportError}</span>
              </span>
            )}
            {exportedName && !exportError && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {exportedName}
              </span>
            )}
            <CanvaButton bridge={canva} onOpen={handleOpenInCanva} disabled={isPhotoLoading} />
            <div className="flex rounded-xl border border-violet-900/30 bg-slate-950/40 p-1">
              {EXPORT_FORMATS.map((format) => (
                <button
                  key={format.id}
                  type="button"
                  aria-pressed={exportFormat === format.id}
                  onClick={() => setExportFormat(format.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    exportFormat === format.id ? "bg-violet-600/40 text-white" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {format.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting || isPhotoLoading}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 via-indigo-500 to-fuchsia-500 shadow-[0_0_25px_rgba(124,58,237,0.3)] transition hover:opacity-95 disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed"
            >
              {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              Export {exportFormat === "png" ? "PNG" : "JPG"}
            </button>
          </div>
        </div>

        <CanvaNoticeBar bridge={canva} />

        <BannerCanvas
          doc={doc}
          image={loadedImage?.image ?? null}
          selectedId={selectedId}
          fontsVersion={fontsVersion}
          onSelect={setSelectedId}
          onMove={moveElement}
          onResize={resizeElement}
          onDropItem={dropLibraryItem}
        />

        <div className="flex shrink-0 items-center gap-2 overflow-x-auto pb-1 [scrollbar-color:#4c1d95_transparent] [scrollbar-width:thin]">
          <ImageSourceButtons onFile={handleUpload} onChooseGeneration={() => setIsPickerOpen(true)} />
          <span className="mx-1 h-10 w-px shrink-0 bg-violet-900/40" aria-hidden />

          <button
            type="button"
            onClick={() => selectPhoto(null)}
            aria-pressed={!photo}
            className={`h-16 w-16 shrink-0 rounded-xl border bg-slate-950/40 flex flex-col items-center justify-center gap-1 text-[10px] transition ${
              photo
                ? "border-violet-900/30 text-slate-500 hover:border-violet-500/40 hover:text-slate-300"
                : "border-violet-500 text-slate-200 ring-2 ring-violet-500/30"
            }`}
          >
            <ImageOff className="w-4 h-4" />
            No photo
          </button>

          {photo?.source === "upload" && (
            <button
              type="button"
              className="h-16 w-16 shrink-0 rounded-xl overflow-hidden border border-violet-500 ring-2 ring-violet-500/30"
              title={photo.label}
            >
              <img src={photo.url} alt={photo.label} className="h-full w-full object-cover" />
            </button>
          )}

          {isLoadingImages ? (
            <span className="inline-flex items-center gap-1.5 px-2 text-[11px] text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading generations...
            </span>
          ) : generations.length === 0 ? (
            photo?.source !== "upload" && (
              <span className="px-2 text-[11px] text-slate-500">
                No generations yet — upload a product photo for the banner.
              </span>
            )
          ) : (
            generations.map((asset) => {
              const active = photo?.url === asset.url;
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() =>
                    selectPhoto({ url: asset.url, label: asset.productName ?? "Generation", source: "generation" })
                  }
                  title={asset.productName ?? undefined}
                  className={`h-16 w-16 shrink-0 rounded-xl overflow-hidden border bg-slate-950 transition ${
                    active ? "border-violet-500 ring-2 ring-violet-500/30" : "border-violet-900/30 hover:border-violet-500/40"
                  }`}
                >
                  <img src={asset.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              );
            })
          )}
        </div>
      </section>

      <aside className={`${GLASS_TAB_GROUP} w-72 shrink-0 overflow-y-auto p-5`}>
        <InspectorPanel
          doc={doc}
          selected={selected}
          hasImage={Boolean(photo)}
          onDocChange={changeDocument}
          onElementChange={changeSelected}
          onDeselect={() => setSelectedId(null)}
          onDelete={deleteSelected}
          onDuplicate={duplicateSelected}
          onBringToFront={bringSelectedToFront}
          onSendToBack={sendSelectedToBack}
          onAddText={() => addElement(createText(0.5, 0.5 + cascadeOffset()))}
          onAddPrice={() => addElement(createPriceTag(0.5 + cascadeOffset(), 0.75))}
          onAddDiscountBadge={addDiscountBadge}
        />
      </aside>
      <GenerationPickerModal
        open={isPickerOpen}
        onClose={closePicker}
        onSelect={handlePickGeneration}
        selectedUrl={photo?.url}
      />
    </div>
  );
}
