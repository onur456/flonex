import Link from "next/link";
import { Menu } from "lucide-react";
import { BrandMark } from "./BrandMark";

const focus =
  "rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

const NAV = [
  { href: "/#features", label: "Features" },
  { href: "/#how-it-works", label: "How it Works" },
  { href: "/#integrations", label: "Integrations" },
] as const;

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0A0C0E]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <BrandMark />

        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`${focus} text-sm text-zinc-400 transition hover:text-white`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className={`${focus} hidden px-3 py-1.5 text-sm font-medium text-zinc-400 transition hover:text-white sm:inline`}
          >
            Sign In
          </Link>
          <Link
            href="/studio"
            className={`${focus} whitespace-nowrap rounded-lg bg-gradient-to-r from-emerald-500 to-green-400 px-3 py-1.5 text-xs font-semibold text-white shadow-[0_0_25px_rgba(16,185,129,0.2)] transition hover:opacity-95 sm:text-sm`}
          >
            <span className="sm:hidden">Studio</span>
            <span className="hidden sm:inline">Open AI Studio</span>
          </Link>

          <details className="relative lg:hidden">
            <summary
              className={`${focus} flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg border border-white/10 text-white/80 [&::-webkit-details-marker]:hidden`}
            >
              <Menu className="h-4 w-4" aria-hidden />
              <span className="sr-only">Open menu</span>
            </summary>
            <div className="absolute right-0 mt-2 w-52 rounded-xl border border-white/10 bg-[#121619] p-2 shadow-2xl backdrop-blur-xl">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${focus} block px-3 py-2 text-sm text-zinc-400 hover:bg-white/5 hover:text-white`}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/login"
                className={`${focus} block px-3 py-2 text-sm text-zinc-400 hover:bg-white/5 hover:text-white sm:hidden`}
              >
                Sign In
              </Link>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
