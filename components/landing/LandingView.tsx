import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Captions,
  Clapperboard,
  ImageIcon,
  ScanSearch,
  ShoppingBag,
  Sparkles,
  Store,
  Upload,
  Wand2,
} from "lucide-react";
import { MarketingFooter } from "./MarketingFooter";
import { MarketingHeader } from "./MarketingHeader";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-400";

function Glyph({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      {children}
    </svg>
  );
}

function TikTokGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path
        fill="currentColor"
        d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.76-.37 2.89 2.89 0 0 1 2.88-2.88c.28 0 .54.04.8.1v-3.5a6.37 6.37 0 0 0-.8-.05 6.34 6.34 0 1 0 6.34 6.34V8.7a8.19 8.19 0 0 0 4.76 1.52V6.8c-.35-.03-.7-.07-1-.11Z"
      />
    </Glyph>
  );
}

function InstagramGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path
        fill="currentColor"
        d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm0 2a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H7Zm10.25 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z"
      />
    </Glyph>
  );
}

function FacebookGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path
        fill="currentColor"
        d="M14.5 8.5V6.8c0-.7.5-1.3 1.2-1.3H17V3h-2.1C12.2 3 10.5 4.7 10.5 6.8v1.7H8.5V11h2v10h3.5V11h2.3l.5-2.5h-2.8Z"
      />
    </Glyph>
  );
}

function ShopifyGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path
        fill="currentColor"
        d="M16.6 4.4c-.1-.8-.6-1.2-.6-1.2s-1.2-.1-2.4.1c0 0-1.2-1.3-2.7-1.1-.4.1-1.4.4-1.7 1.7-1.4.4-2.4.9-2.4.9L6 4.9l.3 9.6 8.7 1.5 3.5-1.1-.9-10.5Zm-4.8-.8c.4 0 .7.1 1 .2l-.4 1.4c-.3-.1-.7-.1-1-.1l.4-1.5Zm-.9 2 .6-2.2c.3-.1.5-.1.8-.1l-.6 2.2c.7 0 1.3.1 1.7.2l-.8 8.8-3.3-.7.4-2.2c.4.1.8.1 1.1.1.8 0 1.3-.2 1.4-.7.1-.4-.1-.7-.8-1-.5-.2-.8-.4-.8-.6 0-.2.2-.4.6-.4.3 0 .6 0 .9.1l.3-1.4c-.3-.1-.7-.2-1.1-.2-.9 0-1.5.3-1.6.9-.1.4.1.7.7 1 .5.2.9.4.8.7-.1.3-.4.4-1 .4-.4 0-.8 0-1.2-.1l-.5 2.2 2.4.5.8-8.5Z"
      />
    </Glyph>
  );
}

const CHANNELS = [
  { label: "TikTok", icon: TikTokGlyph },
  { label: "Instagram", icon: InstagramGlyph },
  { label: "Facebook", icon: FacebookGlyph },
  { label: "Shopify", icon: ShopifyGlyph },
] as const;

const STEPS = [
  {
    n: "01",
    title: "Upload & Auto-Analyze",
    body: "Drop any raw product image. Gemini Vision instantly detects items and generates prompts.",
    icon: ScanSearch,
  },
  {
    n: "02",
    title: "Generate Studio Media",
    body: "Create 4K AI product shots, lifestyle scenes, or short Motion Videos in seconds.",
    icon: Wand2,
  },
  {
    n: "03",
    title: "Multi-Channel Scheduling",
    body: "One-click publish or set automated cron jobs for TikTok, Meta & Shopify.",
    icon: Clapperboard,
  },
] as const;

const CAPABILITIES = [
  {
    title: "AI Photo Engine",
    body: "Switch backgrounds, generate hero shots, and adapt 1:1, 3:4, 9:16 aspect ratios.",
    icon: ImageIcon,
    visual: (
      <div className="flex items-end gap-2">
        {["1:1", "3:4", "9:16"].map((ratio) => (
          <span
            key={ratio}
            className="flex items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-[10px] font-medium text-white/60"
            style={{
              width: ratio === "9:16" ? 28 : ratio === "3:4" ? 36 : 40,
              height: ratio === "1:1" ? 40 : ratio === "3:4" ? 48 : 52,
            }}
          >
            {ratio}
          </span>
        ))}
      </div>
    ),
  },
  {
    title: "Motion Video Generator",
    body: "Create eye-catching TikTok video clips from static product photos.",
    icon: Clapperboard,
    visual: (
      <div className="flex h-14 items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-purple-500 to-pink-500 text-white">
          <Clapperboard className="h-3.5 w-3.5" aria-hidden />
        </span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
          <span className="block h-full w-2/3 rounded-full bg-gradient-to-r from-purple-500 to-pink-500" />
        </span>
        <span className="text-[10px] font-medium text-white/50">0:08</span>
      </div>
    ),
  },
  {
    title: "Smart Captioning",
    body: "AI writes high-converting sales copy (AIDA framework) with hashtags.",
    icon: Captions,
    visual: (
      <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.04] p-3">
        <p className="text-[11px] leading-snug text-white/75">
          Attention → Interest → Desire → Action
        </p>
        <p className="text-[10px] text-pink-300/80">#productlaunch #shopify</p>
      </div>
    ),
  },
  {
    title: "E-Com & Shopify Sync",
    body: "Directly update product listings and sync catalog assets.",
    icon: Store,
    visual: (
      <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
        <ShoppingBag className="h-4 w-4 text-emerald-300" aria-hidden />
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-white/80">Catalog asset synced</p>
          <p className="text-[10px] text-white/40">Shopify · featured image</p>
        </div>
      </div>
    ),
  },
];

function StudioPreview() {
  return (
    <div className="relative mx-auto mt-16 max-w-5xl">
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-8 rounded-[2.5rem] bg-gradient-to-r from-purple-500 to-pink-500 opacity-20 blur-3xl"
      />
      <figure className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0c0d14]/80 shadow-[0_0_80px_rgba(168,85,247,0.18)] backdrop-blur-xl">
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <span className="flex gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          </span>
          <figcaption className="text-[11px] font-medium tracking-wide text-white/45">
            FLONEX Studio · Upload → Generate → Publish
          </figcaption>
        </div>

        <div className="grid divide-y divide-white/10 md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-5">
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
              1 · Upload
            </p>
            <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-white/[0.03]">
              <Upload className="h-5 w-5 text-pink-300" aria-hidden />
              <p className="text-xs font-medium text-white/80">product.jpg</p>
              <p className="text-[10px] text-white/40">Drop a raw product still</p>
            </div>
          </div>

          <div className="p-5">
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
              2 · AI Processing
            </p>
            <div className="flex h-44 flex-col justify-between rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center gap-2 text-xs text-pink-200">
                <Sparkles className="h-3.5 w-3.5 animate-pulse" aria-hidden />
                Gemini Vision analyzing
              </div>
              <div className="space-y-2">
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-purple-500 to-pink-500" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["amber glass", "hero shot", "9:16"].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-white/60"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-[10px] text-white/40">Prompt drafted · 4K still queued</p>
            </div>
          </div>

          <div className="p-5">
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
              3 · Social Post
            </p>
            <div className="flex h-44 gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="w-[72px] shrink-0 overflow-hidden rounded-lg bg-gradient-to-b from-purple-500/40 to-pink-500/30">
                <div className="flex h-full flex-col justify-end p-1.5">
                  <span className="text-[8px] font-medium text-white/80">9:16</span>
                </div>
              </div>
              <div className="min-w-0 flex-1 py-0.5">
                <p className="text-[11px] font-medium text-white/85">Scheduled · TikTok</p>
                <p className="mt-1 text-[10px] leading-relaxed text-white/50">
                  Studio still + motion clip. Caption with AIDA + hashtags, ready to auto-publish.
                </p>
                <p className="mt-2 text-[10px] text-pink-300/80">Tonight 18:00</p>
              </div>
            </div>
          </div>
        </div>
      </figure>
    </div>
  );
}

export function LandingView() {
  return (
    <div className="min-h-full bg-[#090A0F] font-sans text-white antialiased">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-pink-600 focus:px-3 focus:py-2 focus:text-sm"
      >
        Skip to content
      </a>

      <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] overflow-hidden">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-purple-500/20 blur-3xl" />
        <div className="absolute right-0 top-0 h-72 w-72 rounded-full bg-pink-500/15 blur-3xl" />
      </div>

      <MarketingHeader />

      <main id="main" className="relative">
        <section className="mx-auto max-w-6xl px-5 pb-8 pt-16 sm:px-8 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">
              <Sparkles className="h-3 w-3 text-pink-300" aria-hidden />
              AI-powered marketing for e-commerce
            </p>
            <h1 className="mt-6 text-balance text-4xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.08] lg:text-[3.5rem]">
              Turn Product Photos into Viral Visuals & Auto-Publish Everywhere
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-white/60 sm:text-lg">
              FLONEX generates studio-quality AI photos, high-converting motion videos, and
              automatically schedules them directly to TikTok, Instagram, Facebook, and Shopify.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/studio"
                className={`${focus} inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 px-5 py-3 text-sm font-bold text-white shadow-xl shadow-purple-500/25 transition hover:opacity-95`}
              >
                Open AI Studio
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href="/studio?view=social"
                className={`${focus} inline-flex items-center rounded-xl border border-white/15 bg-white/[0.03] px-5 py-3 text-sm font-semibold text-white/85 transition hover:border-white/30 hover:text-white`}
              >
                Connect Socials
              </Link>
            </div>
          </div>

          <ul
            aria-label="Supported channels"
            className="mx-auto mt-10 flex max-w-xl flex-wrap items-center justify-center gap-2"
          >
            {CHANNELS.map((channel) => (
              <li
                key={channel.label}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/75"
              >
                <channel.icon className="h-3.5 w-3.5" />
                {channel.label}
              </li>
            ))}
          </ul>

          <StudioPreview />
        </section>

        <section
          id="how-it-works"
          aria-labelledby="how-heading"
          className="scroll-mt-24 border-t border-white/10"
        >
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <h2
              id="how-heading"
              className="text-balance text-2xl font-bold tracking-tight sm:text-3xl"
            >
              How FLONEX Works in 3 Steps
            </h2>
            <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {STEPS.map((step) => (
                <li key={step.n}>
                  <p className="font-mono text-sm font-medium text-pink-300/80">{step.n}</p>
                  <div className="mt-3 flex items-center gap-2">
                    <step.icon className="h-4 w-4 text-white/50" aria-hidden />
                    <h3 className="text-base font-semibold">{step.title}</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-white/55 text-pretty">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="features"
          aria-labelledby="features-heading"
          className="scroll-mt-24 border-t border-white/10"
        >
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <h2
              id="features-heading"
              className="text-balance text-2xl font-bold tracking-tight sm:text-3xl"
            >
              Core Capabilities
            </h2>
            <ul className="mt-12 grid gap-4 sm:grid-cols-2">
              {CAPABILITIES.map((item) => (
                <li
                  key={item.title}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
                >
                  <div className="mb-5">{item.visual}</div>
                  <div className="flex items-center gap-2">
                    <item.icon className="h-4 w-4 text-pink-300" aria-hidden />
                    <h3 className="text-sm font-semibold">{item.title}</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-white/55 text-pretty">{item.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="integrations"
          aria-labelledby="integrations-heading"
          className="scroll-mt-24 border-t border-white/10"
        >
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <h2
              id="integrations-heading"
              className="text-balance text-2xl font-bold tracking-tight sm:text-3xl"
            >
              Integrations
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/55">
              Connect once in Studio. Publish and schedule from the same calendar.
            </p>
            <ul className="mt-10 divide-y divide-white/10 border-y border-white/10">
              {CHANNELS.map((channel) => (
                <li
                  key={channel.label}
                  className="flex items-center justify-between gap-4 py-4"
                >
                  <div className="flex items-center gap-3">
                    <channel.icon className="h-4 w-4 text-white/70" />
                    <span className="text-sm font-medium">{channel.label}</span>
                  </div>
                  <Link
                    href={channel.label === "Shopify" ? "/studio?view=stores" : "/studio?view=social"}
                    className={`${focus} rounded-lg text-sm text-pink-300 hover:text-pink-200`}
                  >
                    Connect
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
