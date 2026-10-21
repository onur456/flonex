"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  FlaskConical,
  Image as ImageIcon,
  Loader2,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { AB_TEST_DURATIONS, type ABTest } from "@/lib/abTests";
import { startABTest } from "@/lib/abTestsClient";
import { fetchGenerationAssets, type GenerationAsset } from "@/lib/generations";
import {
  fetchShopifyProducts,
  fetchShopifyStores,
  shopifyStoreLabel,
  type ShopifyCatalogProduct,
  type ShopifyStoreRow,
} from "@/lib/shopifyClient";
import { VariantImage } from "./VariantImage";

interface StartABTestModalProps {
  /** Ключи `${shopDomain}|${productId}` товаров, по которым уже идёт тест. */
  busyProductKeys: Set<string>;
  onClose: () => void;
  onStarted: (test: ABTest) => void;
}

/** null — текущая главная картинка товара в Shopify. */
type VariantAChoice = string | null;

export function productKey(shopDomain: string, productId: string): string {
  return `${shopDomain}|${productId}`;
}

const inputClass =
  "w-full rounded-xl border border-violet-900/30 bg-slate-950/60 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-violet-500/50";

function tileClass(selected: boolean) {
  return `relative aspect-[4/5] rounded-xl overflow-hidden border bg-slate-950 transition disabled:opacity-40 disabled:cursor-not-allowed ${
    selected
      ? "border-violet-500 ring-2 ring-violet-500/30"
      : "border-violet-900/30 hover:border-violet-500/40"
  }`;
}

function StepTitle({ step, title }: { step: number; title: string }) {
  return (
    <h3 className="text-xs font-medium text-slate-400">
      <span className="mr-1.5 text-violet-300 tabular-nums">{step}.</span>
      {title}
    </h3>
  );
}

function EmptyHint({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-violet-900/40 bg-slate-950/40 p-6 text-center">
      <ImageIcon className="w-6 h-6 text-slate-600 mx-auto mb-2" />
      <p className="text-xs text-slate-400">{children}</p>
    </div>
  );
}

function GenerationTile({
  asset,
  selected,
  disabled,
  onSelect,
}: {
  asset: GenerationAsset;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onSelect} className={tileClass(selected)}>
      <VariantImage src={asset.url} alt={asset.productName ?? "FLONEX generation"} />
      {selected && (
        <span className="absolute right-1.5 top-1.5 h-5 w-5 rounded-full bg-violet-600 flex items-center justify-center">
          <Check className="w-3 h-3 text-white" />
        </span>
      )}
    </button>
  );
}

export function StartABTestModal({ busyProductKeys, onClose, onStarted }: StartABTestModalProps) {
  const [stores, setStores] = useState<ShopifyStoreRow[]>([]);
  const [shopDomain, setShopDomain] = useState("");
  const [products, setProducts] = useState<ShopifyCatalogProduct[]>([]);
  const [generations, setGenerations] = useState<GenerationAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);

  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  const [variantA, setVariantA] = useState<VariantAChoice>(null);
  const [variantB, setVariantB] = useState<string | null>(null);
  const [durationDays, setDurationDays] = useState<number>(14);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSubmitting, onClose]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [storePayload, assets] = await Promise.all([
          fetchShopifyStores(),
          fetchGenerationAssets(48).catch(() => [] as GenerationAsset[]),
        ]);
        if (cancelled) return;
        const firstShop = storePayload.stores[0]?.shopDomain ?? "";
        setStores(storePayload.stores);
        setShopDomain(firstShop);
        setIsLoadingProducts(Boolean(firstShop));
        setGenerations(assets.filter((asset) => asset.assetType === "photo" || asset.assetType === "banner"));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Не удалось загрузить данные");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!shopDomain) return;
    let cancelled = false;
    void fetchShopifyProducts(shopDomain)
      .then((payload) => {
        if (!cancelled) setProducts(payload.products);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Не удалось загрузить товары");
      })
      .finally(() => {
        if (!cancelled) setIsLoadingProducts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shopDomain]);

  const product = products.find((item) => item.id === productId) ?? null;

  const changeStore = (domain: string) => {
    setShopDomain(domain);
    setProducts([]);
    setProductId(null);
    setIsLoadingProducts(true);
  };

  const filteredProducts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? products.filter((item) => item.title.toLowerCase().includes(needle)) : products;
  }, [products, query]);

  const selectProduct = (item: ShopifyCatalogProduct) => {
    setProductId(item.id);
    setVariantA(item.imageUrl ? null : generations[0]?.url ?? null);
    setError(null);
  };

  const variantAUrl = variantA ?? product?.imageUrl ?? null;
  const canSubmit = Boolean(
    product && variantAUrl && variantB && variantAUrl !== variantB && !isSubmitting
  );

  const handleSubmit = async () => {
    if (!product || !variantB) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const test = await startABTest({
        shopDomain,
        productId: product.id,
        variantAImageUrl: variantA,
        variantBImageUrl: variantB,
        durationDays,
      });
      onStarted(test);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось запустить тест");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.button
        type="button"
        aria-label="Close A/B test dialog"
        onClick={() => !isSubmitting && onClose()}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ab-test-modal-title"
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-violet-900/30 bg-[#0b0f19]/90 backdrop-blur-xl shadow-[0_0_25px_rgba(124,58,237,0.3)]"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 px-6 py-4 border-b border-violet-900/30 bg-[#0b0f19]/95 backdrop-blur">
          <div>
            <h2 id="ab-test-modal-title" className="text-base font-semibold text-white">
              Start A/B Test
            </h2>
            <p className="text-xs text-slate-400">
              Pick a product, the two images to compare, and how long to run the test
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-6 space-y-6">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
              Loading stores and generations...
            </div>
          ) : stores.length === 0 ? (
            <EmptyHint>Connect a Shopify store in Products &amp; Stores to start a test.</EmptyHint>
          ) : (
            <>
              <section className="space-y-2">
                <StepTitle step={1} title="Shopify product" />
                <div className="flex flex-col sm:flex-row gap-2">
                  {stores.length > 1 && (
                    <select
                      value={shopDomain}
                      onChange={(event) => changeStore(event.target.value)}
                      className={`${inputClass} sm:w-56`}
                    >
                      {stores.map((store) => (
                        <option key={store.id} value={store.shopDomain}>
                          {shopifyStoreLabel(store.shopDomain)}
                        </option>
                      ))}
                    </select>
                  )}
                  <label className="relative block flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search products..."
                      className={`${inputClass} pl-9`}
                    />
                  </label>
                </div>

                {isLoadingProducts ? (
                  <div className="flex items-center gap-2 py-6 justify-center text-xs text-slate-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" /> Loading products...
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    {products.length === 0 ? "This store has no products yet" : `No products match “${query}”`}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                    {filteredProducts.map((item) => {
                      const busy = busyProductKeys.has(productKey(shopDomain, item.id));
                      const active = productId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={busy}
                          onClick={() => selectProduct(item)}
                          className={`flex items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition ${
                            active
                              ? "border-violet-500/40 bg-gradient-to-r from-violet-600/30 via-indigo-600/30 to-purple-600/30 text-white"
                              : "border-violet-900/30 bg-slate-950/40 text-slate-300 hover:border-violet-500/20 hover:bg-white/[0.05]"
                          } ${busy ? "opacity-40 cursor-not-allowed hover:bg-slate-950/40" : ""}`}
                        >
                          <div className="h-10 w-10 shrink-0 rounded-lg overflow-hidden border border-violet-900/30 bg-slate-950">
                            <VariantImage src={item.imageUrl} alt="" compact />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium truncate">{item.title}</p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {busy ? "Test already running" : item.status.toLowerCase()}
                            </p>
                          </div>
                          {active && <Check className="w-4 h-4 shrink-0 text-violet-300" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="space-y-2">
                <StepTitle step={2} title="Variant A · control" />
                {!product ? (
                  <p className="text-[11px] text-slate-500">Select a product first.</p>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-64 overflow-y-auto pr-1">
                    <button
                      type="button"
                      disabled={!product.imageUrl}
                      onClick={() => setVariantA(null)}
                      className={tileClass(variantA === null && Boolean(product.imageUrl))}
                    >
                      <VariantImage src={product.imageUrl} alt={`${product.title} current image`} />
                      <span className="absolute bottom-1 left-1 right-1 inline-flex items-center gap-1 rounded bg-slate-950/85 px-1 py-0.5 text-[9px] text-slate-200">
                        <ShoppingBag className="w-2.5 h-2.5 shrink-0 text-emerald-400" />
                        <span className="truncate">Current</span>
                      </span>
                    </button>
                    {generations.map((asset) => (
                      <GenerationTile
                        key={asset.id}
                        asset={asset}
                        selected={variantA === asset.url}
                        disabled={asset.url === variantB}
                        onSelect={() => setVariantA(asset.url)}
                      />
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-2">
                <StepTitle step={3} title="Variant B · FLONEX AI image" />
                {generations.length === 0 ? (
                  <EmptyHint>No generated images yet. Create one in Content Studio first.</EmptyHint>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-64 overflow-y-auto pr-1">
                    {generations.map((asset) => (
                      <GenerationTile
                        key={asset.id}
                        asset={asset}
                        selected={variantB === asset.url}
                        disabled={!product || asset.url === variantAUrl}
                        onSelect={() => setVariantB(asset.url)}
                      />
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-2">
                <StepTitle step={4} title="Duration" />
                <div className="grid grid-cols-4 gap-2">
                  {AB_TEST_DURATIONS.map((days) => {
                    const active = durationDays === days;
                    return (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setDurationDays(days)}
                        aria-pressed={active}
                        className={`rounded-xl border px-3 py-2.5 text-sm font-medium tabular-nums transition ${
                          active
                            ? "border-violet-500/40 bg-gradient-to-r from-violet-600/30 via-indigo-600/30 to-purple-600/30 text-white"
                            : "border-violet-900/30 bg-slate-950/40 text-slate-300 hover:border-violet-500/20 hover:bg-white/[0.05]"
                        }`}
                      >
                        {days} days
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
              <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
              <p className="text-xs text-rose-200 break-words">{error}</p>
            </div>
          )}
        </div>

        <footer className="sticky bottom-0 flex justify-end gap-2 px-6 py-4 border-t border-violet-900/30 bg-[#0b0f19]/95">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-violet-600 via-indigo-500 to-fuchsia-500 shadow-[0_0_25px_rgba(124,58,237,0.3)] disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FlaskConical className="w-3.5 h-3.5" />
            )}
            Start Test
          </button>
        </footer>
      </motion.div>
    </div>
  );
}
