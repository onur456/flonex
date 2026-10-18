"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { AlertTriangle, CheckCircle2, Download, ImageOff, Loader2, Upload } from "lucide-react";
import { GLASS_TAB_GROUP } from "@/components/ui/GlassTabButton";
import {
  BADGE_LIBRARY,
  INITIAL_BANNER,
  clamp01,
  createBadge,
  createElementId,
  createPriceTag,
  createText,
  findPreset,
  type BadgeTemplate,
  type BannerDocument,
  type BannerElement,
  type BannerPresetId,
} from "@/lib/bannerStudio";
import { exportBanner, loadBannerFonts, type BannerExportFormat } from "@/lib/bannerRender";
import type { CanvaImportResult } from "@/lib/canvaClient";
import { fetchGenerationAssets, type GenerationAsset } from "@/lib/generations";
import { CanvaButton, CanvaNoticeBar } from "@/components/canva/CanvaControls";
import { useCanvaBridge, type CanvaReturnEvent } from "@/components/canva/useCanvaBridge";
import { BadgeLibrary } from "./BadgeLibrary";
import { BannerCanvas } from "./BannerCanvas";
import { BANNER_FONT_FAMILY } from "./fonts";
import { InspectorPanel, type DocumentPatch, type ElementPatch } from "./InspectorPanel";
import { PresetPicker } from "./PresetPicker";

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
  const [doc, setDoc] = useState<BannerDocument>(INITIAL_BANNER);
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
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const updateElements = useCallback((update: (elements: BannerElement[]) => BannerElement[]) => {
    setDoc((prev) => ({ ...prev, elements: update(prev.elements) }));
    setExportedName(null);
  }, []);

  const moveElement = useCallback(
    (id: string, x: number, y: number) =>
      updateElements((elements) => elements.map((el) => (el.id === id ? { ...el, x, y } : el))),
    [updateElements]
  );

  const addElement = (element: BannerElement) => {
    updateElements((elements) => [...elements, element]);
    setSelectedId(element.id);
  };

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    updateElements((elements) => elements.filter((el) => el.id !== selectedId));
    setSelectedId(null);
  }, [selectedId, updateElements]);

  useEffect(() => {
    if (!selectedId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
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
      updateElements((elements) =>
        elements.map((el) =>
          el.id === selectedId ? { ...el, x: clamp01(el.x + move[0]), y: clamp01(el.y + move[1]) } : el
        )
      );
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedId, deleteSelected, updateElements]);

  const changeDocument = (patch: DocumentPatch) => {
    setDoc((prev) => ({ ...prev, ...patch }));
    setExportedName(null);
  };

  const changePreset = (presetId: BannerPresetId) => {
    setDoc((prev) => ({ ...prev, presetId }));
    setExportedName(null);
    setExportError(null);
  };

  const changeSelected = (patch: ElementPatch) => {
    if (!selectedId) return;
    updateElements((elements) =>
      elements.map((el) => (el.id === selectedId ? ({ ...el, ...patch } as BannerElement) : el))
    );
  };

  const cascadeOffset = () => ((doc.elements.length % 5) - 2) * 0.04;

  const addBadgeFromLibrary = (template: BadgeTemplate) => {
    const offset = cascadeOffset();
    addElement(createBadge(template, 0.5 + offset, 0.5 + offset));
  };

  const dropBadge = (templateId: string, x: number, y: number) => {
    const template = BADGE_LIBRARY.find((badge) => badge.id === templateId);
    if (template) addElement(createBadge(template, x, y));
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

  const duplicateSelected = () => {
    if (!selected) return;
    addElement({ ...selected, id: createElementId(), x: clamp01(selected.x + 0.03), y: clamp01(selected.y + 0.03) });
  };

  const bringSelectedToFront = () => {
    if (!selected) return;
    updateElements((elements) => [...elements.filter((el) => el.id !== selected.id), selected]);
  };

  const selectPhoto = (next: ProductPhoto | null) => {
    setPhoto(next);
    setExportError(null);
    setExportedName(null);
  };

  const handleUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    if (uploadUrlRef.current) URL.revokeObjectURL(uploadUrlRef.current);
    const url = URL.createObjectURL(file);
    uploadUrlRef.current = url;
    selectPhoto({ url, label: file.name, source: "upload" });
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
      <aside className="w-64 shrink-0 space-y-4 overflow-y-auto">
        <section className="space-y-2">
          <p className="px-1 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Size</p>
          <div className={`${GLASS_TAB_GROUP} p-1`}>
            <PresetPicker value={doc.presetId} onChange={changePreset} />
          </div>
        </section>
        <section className="space-y-2">
          <p className="px-1 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Marketing badges</p>
          <div className={`${GLASS_TAB_GROUP} space-y-3 p-3`}>
            <BadgeLibrary onAdd={addBadgeFromLibrary} />
            <p className="text-[11px] leading-relaxed text-slate-500">Drag a badge onto the canvas or click to add it.</p>
          </div>
        </section>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-100">
              {preset.label} <span className="font-normal text-slate-500">{preset.ratio}</span>
            </p>
            <p className="text-[11px] tabular-nums text-slate-500">
              {preset.width} × {preset.height}px · {doc.elements.length} layers
            </p>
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
          onDropBadge={dropBadge}
        />

        <div className="flex shrink-0 items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-16 w-16 shrink-0 rounded-xl border border-dashed border-violet-900/50 bg-slate-950/40 flex flex-col items-center justify-center gap-1 text-[10px] text-slate-400 transition hover:border-violet-500/40 hover:text-slate-200"
          >
            <Upload className="w-4 h-4" />
            Upload
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleUpload} className="hidden" />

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
          onAddText={() => addElement(createText(0.5, 0.5 + cascadeOffset()))}
          onAddPrice={() => addElement(createPriceTag(0.5 + cascadeOffset(), 0.75))}
          onAddDiscountBadge={addDiscountBadge}
        />
      </aside>
    </div>
  );
}
