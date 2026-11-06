import Link from "next/link";
import { BrandMark } from "./BrandMark";

const focus =
  "rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

const LINKS = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-of-service", label: "Terms of Service" },
  { href: "/support", label: "Support" },
  { href: "/status", label: "API Status" },
] as const;

export function MarketingFooter() {
  return (
    <footer className="border-t border-white/10">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-10 sm:px-8 sm:py-12">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <BrandMark />
          <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-2">
            {LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`${focus} text-sm font-medium text-zinc-400 underline-offset-4 hover:text-white hover:underline`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <p className="text-xs text-zinc-500">
          © 2026 FLONEX AI Studio. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
