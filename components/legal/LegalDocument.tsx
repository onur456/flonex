import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL_DRAFT_NOTICE, LEGAL_UPDATED } from "./legalMeta";
import { SiteFooter } from "./SiteFooter";

export interface LegalTocItem {
  id: string;
  title: string;
}

interface LegalDocumentProps {
  title: string;
  description: string;
  otherHref: "/privacy" | "/terms";
  otherLabel: string;
  sections: LegalTocItem[];
  children: ReactNode;
}

const navLink =
  "text-sm text-slate-300 hover:text-white rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400";

export function LegalDocument({
  title,
  description,
  otherHref,
  otherLabel,
  sections,
  children,
}: LegalDocumentProps) {
  return (
    <div className="min-h-full bg-slate-950 text-slate-100 font-sans antialiased">
      <a
        href="#legal-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-3 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>

      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden">
        <div className="absolute -top-24 -left-16 h-64 w-64 rounded-full bg-indigo-600/15 blur-3xl" />
        <div className="absolute -top-10 right-0 h-56 w-56 rounded-full bg-purple-600/10 blur-3xl" />
      </div>

      <header className="relative border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400">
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
          </Link>
          <nav aria-label="Document" className="flex items-center gap-4">
            <Link href={otherHref} className={navLink}>
              {otherLabel}
            </Link>
            <Link href="/" className={`${navLink} font-medium text-indigo-300 hover:text-indigo-200`}>
              Back to Flonex
            </Link>
          </nav>
        </div>
      </header>

      <div className="relative mx-auto grid max-w-6xl gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:py-14">
        <nav
          aria-label="Table of contents"
          className="lg:sticky lg:top-8 lg:self-start"
        >
          <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            On this page
          </p>
          <ol className="mt-3 space-y-1.5 text-sm">
            {sections.map((section, index) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="group flex gap-2 rounded-md px-1 py-0.5 text-slate-400 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
                >
                  <span className="w-5 shrink-0 tabular-nums text-slate-600 group-hover:text-slate-400">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>{section.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article id="legal-content" className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-400">
            Legal
          </p>
          <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 max-w-[65ch] text-pretty text-slate-400">{description}</p>
          <p className="mt-4 text-sm text-slate-500">Last updated: {LEGAL_UPDATED}</p>

          <aside className="mt-6 max-w-[65ch] border-l-2 border-amber-400/50 pl-4 text-sm leading-6 text-amber-100/90">
            {LEGAL_DRAFT_NOTICE}
          </aside>

          <div className="legal-prose mt-10 max-w-[65ch] text-[15px] leading-7 text-pretty text-slate-300 [&_a]:rounded-sm [&_a]:text-indigo-300 [&_a]:underline-offset-2 [&_a:hover]:underline [&_a]:focus-visible:outline [&_a]:focus-visible:outline-2 [&_a]:focus-visible:outline-offset-2 [&_a]:focus-visible:outline-indigo-400 [&_code]:font-mono [&_code]:text-[13px] [&_code]:text-slate-100 [&_h2]:mt-12 [&_h2]:scroll-mt-24 [&_h2]:border-t [&_h2]:border-slate-800/80 [&_h2]:pt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_h2:first-of-type]:mt-0 [&_h2:first-of-type]:border-t-0 [&_h2:first-of-type]:pt-0 [&_h3]:mt-6 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-slate-100 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5">
            {children}
          </div>

          <SiteFooter />
        </article>
      </div>
    </div>
  );
}

export function LegalGap({ children }: { children: string }) {
  return (
    <span className="rounded-sm bg-amber-500/15 px-1 py-0.5 font-medium text-amber-100">
      {children}
    </span>
  );
}
