import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LandingView } from "@/components/landing/LandingView";

export const metadata: Metadata = {
  title: "FLONEX — Turn Product Photos into Viral Visuals",
  description:
    "FLONEX generates studio-quality AI photos, high-converting motion videos, and automatically schedules them directly to TikTok, Instagram, Facebook, and Shopify.",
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

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  if (hasStudioQuery(params)) {
    redirect(`/studio${studioQueryString(params)}`);
  }

  return <LandingView />;
}
