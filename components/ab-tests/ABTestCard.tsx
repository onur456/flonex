"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  ShoppingBag,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  shopifyProductAdminUrl,
  type ABTest,
  type ABVariant,
  type ABVariantKey,
} from "@/lib/abTests";
import { shopifyStoreLabel } from "@/lib/shopifyClient";
import { VariantImage } from "./VariantImage";

interface ABTestCardProps {
  test: ABTest;
  onApplyWinner: (testId: string) => Promise<void>;
}

const VARIANT_LABEL: Record<ABVariantKey, string> = {
  A: "Current",
  B: "FLONEX AI",
};

function VariantTile({
  variantKey,
  variant,
  badge,
  dimmed,
  productTitle,
}: {
  variantKey: ABVariantKey;
  variant: ABVariant;
  badge: "winner" | "leading" | null;
  dimmed: boolean;
  productTitle: string;
}) {
  return (
    <figure className="min-w-0 space-y-2">
      <div
        className={`relative aspect-[4/5] rounded-xl overflow-hidden border bg-slate-950 transition-colors ${
          badge === "winner"
            ? "border-amber-400/60 shadow-[0_0_25px_rgba(251,191,36,0.18)]"
            : badge === "leading"
              ? "border-violet-500/50"
              : "border-violet-900/30"
        }`}
      >
        <VariantImage src={variant.imageUrl} alt={`${productTitle} — variant ${variantKey}`} />
        {dimmed && <div className="absolute inset-0 bg-slate-950/40" />}

        {badge === "winner" && (
          <motion.span
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 24 }}
            className="absolute right-2 top-2 rounded-md bg-gradient-to-r from-amber-400 to-orange-500 px-2 py-1 text-[10px] font-extrabold tracking-wide text-slate-950 shadow-lg shadow-orange-500/30"
          >
            WINNER 🔥
          </motion.span>
        )}
        {badge === "leading" && (
          <span className="absolute right-2 top-2 rounded-md border border-violet-500/40 bg-slate-950/80 px-2 py-1 text-[10px] font-semibold tracking-wide text-violet-200 backdrop-blur">
            LEADING
          </span>
        )}
      </div>

      <figcaption className="flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-slate-300">
          {variantKey === "A" ? (
            <ShoppingBag className="w-3 h-3 shrink-0 text-emerald-400" />
          ) : (
            <Sparkles className="w-3 h-3 shrink-0 text-violet-300" />
          )}
          <span className="truncate">
            <span className="font-semibold">{variantKey}</span> · {VARIANT_LABEL[variantKey]}
          </span>
        </span>
        <span className="shrink-0 tabular-nums text-slate-500">
          {variant.ctr === null ? "No views yet" : `${variant.ctr.toFixed(2)}% CTR`}
        </span>
      </figcaption>
    </figure>
  );
}

export function ABTestCard({ test, onApplyWinner }: ABTestCardProps) {
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isActive = test.status === "active";
  const pick = test.winner ?? test.leader;
  const badgeFor = (key: ABVariantKey) =>
    test.winner === key ? "winner" : !test.winner && test.leader === key ? "leading" : null;

  const handleApply = async () => {
    setIsApplying(true);
    setError(null);
    try {
      await onApplyWinner(test.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось применить победителя");
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="rounded-2xl border border-violet-900/30 bg-[#0b0f19]/60 backdrop-blur-md p-5 flex flex-col gap-4"
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-100 truncate">{test.productTitle}</h3>
          <a
            href={shopifyProductAdminUrl(test.shopDomain, test.productId)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-300 transition"
          >
            {shopifyStoreLabel(test.shopDomain)}
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {isActive ? (
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
            Active · Day {test.day} of {test.durationDays}
          </span>
        ) : (
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-slate-600/40 bg-slate-500/10 px-2.5 py-1 text-[11px] font-medium text-slate-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Completed
          </span>
        )}
      </header>

      <div className="relative grid grid-cols-2 gap-3">
        <VariantTile
          variantKey="A"
          variant={test.variantA}
          badge={badgeFor("A")}
          dimmed={pick === "B"}
          productTitle={test.productTitle}
        />
        <VariantTile
          variantKey="B"
          variant={test.variantB}
          badge={badgeFor("B")}
          dimmed={pick === "A"}
          productTitle={test.productTitle}
        />
        <span className="pointer-events-none absolute left-1/2 top-[calc((100%-1.5rem)/2)] -translate-x-1/2 -translate-y-1/2 h-8 w-8 rounded-full border border-violet-900/40 bg-[#0b0f19] flex items-center justify-center text-[10px] font-bold uppercase text-slate-400">
          vs
        </span>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
          <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
          <p className="text-xs text-rose-200 break-words">{error}</p>
        </div>
      )}

      <footer className="mt-auto flex justify-end border-t border-slate-800/80 pt-4">
        {test.appliedAt && test.winner ? (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Variant {test.winner} is live on Shopify
          </span>
        ) : (
          <button
            type="button"
            onClick={handleApply}
            disabled={!pick || isApplying}
            title={
              pick
                ? `Make variant ${pick} the main product image in Shopify`
                : "Not enough traffic to pick a winner yet"
            }
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 via-indigo-500 to-fuchsia-500 shadow-[0_0_25px_rgba(124,58,237,0.3)] transition hover:opacity-95 disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed"
          >
            {isApplying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trophy className="w-3.5 h-3.5" />
            )}
            Apply Winner to Shopify
          </button>
        )}
      </footer>
    </motion.article>
  );
}
