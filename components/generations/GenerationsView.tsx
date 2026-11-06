"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Box,
  Download,
  ImageOff,
  LayoutGrid,
  Loader2,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import { GlassTabButton, GLASS_TAB_GROUP } from "@/components/ui/GlassTabButton";
import {
  deleteGenerationAsset,
  fetchGenerationAssets,
  fileNameForAsset,
  type GenerationAsset,
  type GenerationType,
} from "@/lib/generations";
import { fetchShopifyStores, publishShopifyProduct } from "@/lib/shopifyClient";
import type { PublishMedia } from "@/components/social/PublishModal";

type FilterId = "all" | GenerationType;

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "photo", label: "Photos" },
  { id: "video", label: "Videos" },
  { id: "banner", label: "Banners" },
  { id: "3d", label: "3D Models" },
];

const TYPE_LABEL: Record<GenerationType, string> = {
  photo: "Photo",
  video: "Video",
  banner: "Banner",
  "3d": "3D",
};

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

interface GenerationsViewProps {
  onCreate: () => void;
  onPublish: (media: PublishMedia, productName?: string) => void;
}

export function GenerationsView({ onCreate, onPublish }: GenerationsViewProps) {
  const [filter, setFilter] = useState<FilterId>("all");
  const [assets, setAssets] = useState<GenerationAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const next = await fetchGenerationAssets(120);
      setAssets(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load generations");
      setAssets([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(
    () => (filter === "all" ? assets : assets.filter((asset) => asset.assetType === filter)),
    [assets, filter]
  );

  const handleDownload = async (asset: GenerationAsset) => {
    setBusyId(asset.id);
    try {
      const response = await fetch(asset.url);
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = fileNameForAsset(asset);
      link.click();
      URL.revokeObjectURL(href);
    } catch {
      window.open(asset.url, "_blank", "noopener,noreferrer");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (asset: GenerationAsset) => {
    if (!window.confirm(`Delete “${asset.title}”? This cannot be undone.`)) return;
    setBusyId(asset.id);
    try {
      await deleteGenerationAsset(asset.id);
      setAssets((current) => current.filter((item) => item.id !== asset.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete asset");
    } finally {
      setBusyId(null);
    }
  };

  const handleShopify = async (asset: GenerationAsset) => {
    setBusyId(asset.id);
    setNotice(null);
    try {
      const { stores } = await fetchShopifyStores();
      const shopDomain = stores[0]?.shopDomain;
      if (!shopDomain) {
        throw new Error("Connect Shopify in Products & Stores first.");
      }
      const isModel = asset.assetType === "3d";
      await publishShopifyProduct({
        shopDomain,
        title: asset.title,
        description: asset.title,
        price: "0.00",
        imageUrls: isModel ? (asset.previewUrl ? [asset.previewUrl] : []) : [asset.url],
        model3dUrl: isModel ? asset.url : null,
      });
      setNotice(`Published “${asset.title}” to Shopify`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Shopify publish failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={`${GLASS_TAB_GROUP} inline-flex flex-wrap gap-1 p-1.5`}>
          {FILTERS.map((item) => (
            <GlassTabButton
              key={item.id}
              active={filter === item.id}
              layoutId="generationsFilter"
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </GlassTabButton>
          ))}
        </div>
        <p className="text-xs tabular-nums text-slate-500">
          {visible.length} of {assets.length} assets
        </p>
      </div>

      {notice && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {notice}
        </p>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5">
          <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-rose-300">Library error</p>
            <p className="mt-1 break-words text-[11px] text-rose-200/80">{error}</p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                void load();
              }}
              className="mt-2 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-label="Loading generations">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="aspect-[3/4] animate-pulse rounded-xl bg-slate-800/50" />
          ))}
        </div>
      )}

      {!isLoading && visible.length === 0 && (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-16 text-center">
          <LayoutGrid className="mb-3 h-8 w-8 text-slate-600" />
          <p className="text-sm font-semibold text-slate-300">
            {assets.length === 0 ? "No generations yet" : `No ${FILTERS.find((item) => item.id === filter)?.label.toLowerCase()} yet`}
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Generate a photo, video, banner or 3D model — it stays here after refresh.
          </p>
          <button
            type="button"
            onClick={onCreate}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-400 px-4 py-2 text-sm font-semibold text-white shadow-[0_0_25px_rgba(16,185,129,0.2)] transition hover:opacity-95"
          >
            <Sparkles className="h-4 w-4" />
            Create Content
          </button>
        </div>
      )}

      {!isLoading && visible.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((asset) => {
            const busy = busyId === asset.id;
            return (
              <li key={asset.id}>
                <article className="group relative overflow-hidden rounded-xl border border-white/10 bg-slate-950 transition hover:border-emerald-500/50">
                  <div className="relative aspect-[3/4] bg-slate-900">
                    <AssetPreview asset={asset} />
                    <span className="absolute left-2 top-2 rounded-md border border-white/10 bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-100">
                      {TYPE_LABEL[asset.assetType]}
                    </span>
                    {busy && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/55">
                        <Loader2 className="h-5 w-5 animate-spin text-emerald-200" />
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 border-t border-white/10 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-100">{asset.title}</p>
                      <p className="text-[10px] tabular-nums text-slate-500">
                        {dateFormat.format(new Date(asset.createdAt))}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <ActionButton
                        label="Download"
                        onClick={() => void handleDownload(asset)}
                        disabled={busy}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </ActionButton>
                      {asset.assetType !== "3d" && (
                        <ActionButton
                          label="Publish to social"
                          onClick={() =>
                            onPublish(
                              { url: asset.url, type: asset.type },
                              asset.title
                            )
                          }
                          disabled={busy}
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </ActionButton>
                      )}
                      {asset.assetType !== "video" && (
                        <ActionButton
                          label="Publish to Shopify"
                          onClick={() => void handleShopify(asset)}
                          disabled={busy}
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                        </ActionButton>
                      )}
                      <ActionButton
                        label="Delete"
                        onClick={() => void handleDelete(asset)}
                        disabled={busy}
                        danger
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </ActionButton>
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function AssetPreview({ asset }: { asset: GenerationAsset }) {
  if (asset.assetType === "video") {
    return (
      <video
        src={asset.url}
        muted
        playsInline
        preload="metadata"
        className="h-full w-full object-cover"
      />
    );
  }

  if (asset.assetType === "3d") {
    if (asset.previewUrl) {
      return (
        <>
          <img src={asset.previewUrl} alt="" className="h-full w-full object-cover" />
          <span className="absolute inset-0 flex items-end justify-end p-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-slate-100">
              <Box className="h-3 w-3" /> GLB
            </span>
          </span>
        </>
      );
    }
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-500">
        <Box className="h-8 w-8" />
        <span className="text-[11px] font-medium">3D model</span>
      </div>
    );
  }

  if (!asset.url) {
    return (
      <div className="flex h-full items-center justify-center text-slate-600">
        <ImageOff className="h-6 w-6" />
      </div>
    );
  }

  return <img src={asset.url} alt="" className="h-full w-full object-cover" />;
}

function ActionButton({
  children,
  label,
  onClick,
  disabled,
  danger,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-7 flex-1 items-center justify-center rounded-lg border text-slate-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-40 ${
        danger
          ? "border-rose-500/20 hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-200"
          : "border-white/10 hover:border-emerald-500/40 hover:bg-white/[0.06] hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}
