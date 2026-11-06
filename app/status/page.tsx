import type { Metadata } from "next";
import { MarketingFooter } from "@/components/landing/MarketingFooter";
import { MarketingHeader } from "@/components/landing/MarketingHeader";

export const metadata: Metadata = {
  title: "API Status | FLONEX",
  description: "Public status of FLONEX studio, publishing, and store-sync services.",
};

const SYSTEMS = [
  { name: "Website & Studio", detail: "flonex.vercel.app and /studio" },
  { name: "AI generation", detail: "Photos, motion video, captions" },
  { name: "TikTok & Meta publishing", detail: "Connect, caption, schedule" },
  { name: "Shopify catalog sync", detail: "Store connect and asset push" },
] as const;

export default function StatusPage() {
  return (
    <div className="min-h-full bg-[#090A0F] font-sans text-white antialiased">
      <MarketingHeader />
      <main className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
          API Status
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Service status</h1>
        <p className="mt-4 text-sm leading-relaxed text-white/60">
          Public board for FLONEX production services. This page reports the intended operating
          state of the live app; it is not a live probe of every dependency.
        </p>
        <ul className="mt-10 divide-y divide-white/10 border-y border-white/10">
          {SYSTEMS.map((system) => (
            <li key={system.name} className="flex items-start justify-between gap-4 py-4">
              <div>
                <p className="text-sm font-medium">{system.name}</p>
                <p className="mt-0.5 text-xs text-white/45">{system.detail}</p>
              </div>
              <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                Operational
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-xs text-white/40">Last updated 6 November 2026.</p>
      </main>
      <MarketingFooter />
    </div>
  );
}
