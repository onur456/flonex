import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarClock, ImageIcon, Video } from "lucide-react";
import { SiteFooter } from "@/components/legal/SiteFooter";

export const metadata: Metadata = {
  title: "FLONEX — AI Content Studio & Cross-Platform Auto-Publishing",
  description:
    "Upload a product photo, generate studio visuals, and schedule content directly to TikTok, Instagram, Facebook, and Shopify.",
};

const STUDIO_QUERY_KEYS = [
  "view",
  "tab",
  "social",
  "shopify",
  "checkout",
  "session_id",
  "connected",
] as const;

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function hasStudioQuery(searchParams: SearchParams): boolean {
  return STUDIO_QUERY_KEYS.some((key) => Boolean(firstValue(searchParams[key])));
}

function studioQueryString(searchParams: SearchParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === "string") query.set(key, value);
    else if (Array.isArray(value)) {
      for (const item of value) query.append(key, item);
    }
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : "";
}

const FEATURES = [
  {
    icon: ImageIcon,
    title: "AI Photos",
    body: "Turn a product still into studio-quality photography for listings, ads, and social.",
  },
  {
    icon: Video,
    title: "Motion Videos",
    body: "Generate short motion clips from the same product photo for TikTok and shop feeds.",
  },
  {
    icon: CalendarClock,
    title: "Multi-Channel Auto-Scheduling",
    body: "Connect TikTok, Meta (Instagram & Facebook), and Shopify stores to caption, schedule, and auto-publish from one unified calendar.",
  },
] as const;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  if (hasStudioQuery(params)) {
    redirect(`/studio${studioQueryString(params)}`);
  }

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 font-sans antialiased">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden">
        <div className="absolute -top-24 -left-16 h-64 w-64 rounded-full bg-indigo-600/15 blur-3xl" />
        <div className="absolute -top-10 right-0 h-56 w-56 rounded-full bg-purple-600/10 blur-3xl" />
      </div>

      <header className="relative border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 text-sm font-bold text-white shadow-lg shadow-indigo-500/20">
              F
            </span>
            <span>
              <span className="block text-lg font-extrabold tracking-wider bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                FLONEX
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-widest text-indigo-400">
                AI CMO Engine
              </span>
            </span>
          </div>
          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/login"
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/60 transition"
            >
              Sign In
            </Link>
            <Link
              href="/studio"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition"
            >
              Open AI Studio
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-indigo-400">
          For e-commerce brands
        </p>
        <h1 className="mt-4 max-w-4xl text-3xl font-extrabold tracking-tight text-slate-50 text-balance sm:text-5xl sm:leading-[1.1]">
          FLONEX — AI Content Studio & Cross-Platform Auto-Publishing
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-400 text-pretty sm:text-lg">
          Upload a product photo, generate studio visuals, and schedule content directly to
          TikTok, Instagram, Facebook, and Shopify.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/studio"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 px-5 py-3 text-sm font-bold text-white shadow-xl shadow-indigo-500/20 transition hover:opacity-95"
          >
            Open AI Studio
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-900/60 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
          >
            Create an account
          </Link>
        </div>

        <section aria-labelledby="features-heading" className="mt-20 border-t border-slate-800/80 pt-12">
          <h2
            id="features-heading"
            className="text-sm font-semibold uppercase tracking-widest text-slate-500"
          >
            What you can run
          </h2>
          <ul className="mt-8 divide-y divide-slate-800/80">
            {FEATURES.map((feature) => (
              <li
                key={feature.title}
                className="grid gap-3 py-6 sm:grid-cols-[minmax(12rem,17rem)_minmax(0,1fr)] sm:items-start"
              >
                <div className="flex items-start gap-3 text-slate-100">
                  <feature.icon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" aria-hidden />
                  <span className="text-sm font-semibold">{feature.title}</span>
                </div>
                <p className="text-sm leading-relaxed text-slate-400 text-pretty">{feature.body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <SiteFooter showHome={false} />
      </div>
    </div>
  );
}
