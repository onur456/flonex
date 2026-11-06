import type { Metadata } from "next";
import Link from "next/link";
import { MarketingFooter } from "@/components/landing/MarketingFooter";
import { MarketingHeader } from "@/components/landing/MarketingHeader";

export const metadata: Metadata = {
  title: "Support | FLONEX",
  description: "How to get help with FLONEX accounts, publishing, and privacy requests.",
};

const focus =
  "rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

export default function SupportPage() {
  return (
    <div className="min-h-full bg-[#0A0C0E] font-sans text-white antialiased">
      <MarketingHeader />
      <main className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Support
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">How to get help</h1>
        <p className="mt-4 text-sm leading-relaxed text-zinc-400">
          FLONEX is the AI content studio at flonex.vercel.app. Use the paths below depending on
          what you need.
        </p>
        <ul className="mt-10 space-y-6 text-sm leading-relaxed text-zinc-400">
          <li>
            <p className="font-semibold text-white">Product and publishing</p>
            <p className="mt-1">
              Sign in and open{" "}
              <Link href="/studio" className={`${focus} text-emerald-400 hover:text-emerald-300`}>
                AI Studio
              </Link>{" "}
              to generate media, connect TikTok / Instagram / Facebook, or sync Shopify.
            </p>
          </li>
          <li>
            <p className="font-semibold text-white">Account access</p>
            <p className="mt-1">
              Use{" "}
              <Link href="/login" className={`${focus} text-emerald-400 hover:text-emerald-300`}>
                Sign In
              </Link>{" "}
              or{" "}
              <Link href="/register" className={`${focus} text-emerald-400 hover:text-emerald-300`}>
                create an account
              </Link>
              . Google sign-in is available on those pages.
            </p>
          </li>
          <li>
            <p className="font-semibold text-white">Privacy and legal requests</p>
            <p className="mt-1">
              See the contact section on the{" "}
              <Link
                href="/privacy-policy#contact"
                className={`${focus} text-emerald-400 hover:text-emerald-300`}
              >
                Privacy Policy
              </Link>{" "}
              and{" "}
              <Link href="/terms-of-service" className={`${focus} text-emerald-400 hover:text-emerald-300`}>
                Terms of Service
              </Link>
              .
            </p>
          </li>
        </ul>
      </main>
      <MarketingFooter />
    </div>
  );
}
