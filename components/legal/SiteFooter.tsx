import Link from "next/link";

const linkClass =
  "text-zinc-400 hover:text-slate-100 underline-offset-2 hover:underline rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

interface SiteFooterProps {
  /** Tight version for the app sidebar. */
  compact?: boolean;
  showHome?: boolean;
}

export function SiteFooter({ compact = false, showHome = true }: SiteFooterProps) {
  return (
    <footer
      className={
        compact
          ? "mt-3 pt-3 border-t border-slate-800/80"
          : "border-t border-slate-800/80 mt-16 pt-6 pb-10"
      }
    >
      <nav
        aria-label="Legal"
        className={
          compact
            ? "flex flex-wrap gap-x-3 gap-y-1 text-[11px] leading-4"
            : "flex flex-wrap items-center gap-x-5 gap-y-2 text-sm"
        }
      >
        <Link href="/privacy-policy" className={linkClass}>
          Privacy Policy
        </Link>
        <Link href="/terms-of-service" className={linkClass}>
          Terms of Service
        </Link>
        {showHome ? (
          <Link href="/" className={linkClass}>
            Home
          </Link>
        ) : null}
      </nav>
      <p className={compact ? "mt-2 text-[10px] leading-4 text-slate-500" : "mt-3 text-xs text-slate-500"}>
        Flonex · AI CMO Engine. Draft legal pages pending legal review.
      </p>
    </footer>
  );
}
