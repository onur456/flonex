"use client";

import { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Info,
  Link2,
  Loader2,
  LogIn,
  PenTool,
  RefreshCw,
  Unlink,
  X,
  type LucideIcon,
} from "lucide-react";
import type { CanvaBridge, CanvaNotice } from "./useCanvaBridge";

const CANVA_LOGIN_URL = "https://www.canva.com/login";

interface CanvaButtonProps {
  bridge: CanvaBridge;
  onOpen: () => void;
  disabled?: boolean;
}

const OUTLINE_BUTTON =
  "inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-600/15 px-3 py-2 text-xs font-semibold text-violet-100 transition hover:bg-violet-600/25 disabled:opacity-40 disabled:cursor-not-allowed";

export function CanvaButton({ bridge, onOpen, disabled }: CanvaButtonProps) {
  const { connection, busy, unavailableReason } = bridge;

  if (!connection) {
    return (
      <button type="button" disabled className={OUTLINE_BUTTON}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Canva
      </button>
    );
  }

  if (!connection.connected) {
    return (
      <>
        <button
          type="button"
          onClick={bridge.connect}
          disabled={Boolean(busy)}
          title={unavailableReason ?? "Connect your Canva account"}
          className={OUTLINE_BUTTON}
        >
          {busy === "connect" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
          Connect Canva
        </button>
        <CanvaConnectDialog bridge={bridge} />
      </>
    );
  }

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={onOpen}
        disabled={Boolean(busy) || disabled}
        title={connection.displayName ? `Canva: ${connection.displayName}` : undefined}
        className={OUTLINE_BUTTON}
      >
        {busy === "open" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PenTool className="h-3.5 w-3.5" />}
        Edit in Canva
      </button>
      <button
        type="button"
        onClick={bridge.disconnect}
        disabled={Boolean(busy)}
        aria-label="Disconnect Canva"
        title="Disconnect Canva"
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white/[0.05] hover:text-rose-300 disabled:opacity-40"
      >
        {busy === "disconnect" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlink className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

const NOTICE_STYLES: Record<CanvaNotice["kind"], { icon: LucideIcon; className: string }> = {
  success: { icon: CheckCircle2, className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" },
  error: { icon: AlertTriangle, className: "border-rose-500/30 bg-rose-500/10 text-rose-200" },
  info: { icon: Info, className: "border-violet-500/30 bg-violet-600/10 text-violet-100" },
};

/** Строка статуса под тулбаром: уведомление и действия с последним дизайном Canva. */
export function CanvaNoticeBar({ bridge }: { bridge: CanvaBridge }) {
  const { notice, design, busy, connection } = bridge;
  const canImport = Boolean(design && connection?.connected);
  if (!notice && !canImport) return null;

  const style = NOTICE_STYLES[notice?.kind ?? "info"];
  const Icon = busy === "import" ? Loader2 : style.icon;

  return (
    <div className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-[11px] ${style.className}`}>
      <Icon className={`h-3.5 w-3.5 shrink-0 ${busy === "import" ? "animate-spin" : ""}`} />
      <span className="min-w-0 flex-1 truncate" title={notice?.text}>
        {notice?.text ?? `Canva design${design?.title ? ` “${design.title}”` : ""} is ready to import`}
      </span>
      {notice?.href && (
        <a
          href={notice.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 font-semibold underline-offset-2 hover:underline"
        >
          {notice.hrefLabel ?? "Open"} <ExternalLink className="h-3 w-3" />
        </a>
      )}
      {design?.editUrl && notice?.href !== design.editUrl && (
        <a
          href={design.editUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 font-semibold underline-offset-2 hover:underline"
        >
          Editor <ExternalLink className="h-3 w-3" />
        </a>
      )}
      {canImport && (
        <button
          type="button"
          onClick={bridge.importDesign}
          disabled={Boolean(busy)}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-current/20 bg-white/5 px-2 py-1 font-semibold transition hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw className="h-3 w-3" /> Import edits
        </button>
      )}
      {notice && busy !== "import" && (
        <button
          type="button"
          onClick={bridge.dismissNotice}
          aria-label="Dismiss"
          className="shrink-0 rounded p-0.5 opacity-70 transition hover:opacity-100"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

function CanvaConnectDialog({ bridge }: { bridge: CanvaBridge }) {
  const titleId = useId();
  const { connectDialogOpen, closeConnectDialog, confirmConnect, busy } = bridge;

  useEffect(() => {
    if (!connectDialogOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeConnectDialog();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [connectDialogOpen, closeConnectDialog]);

  if (typeof document === "undefined" || !connectDialogOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeConnectDialog} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-md rounded-2xl border border-violet-900/40 bg-[#0b0f19]/95 p-6 shadow-[0_0_60px_rgba(124,58,237,0.25)]"
      >
        <button
          type="button"
          onClick={closeConnectDialog}
          aria-label="Close"
          className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
        <h2 id={titleId} className="pr-8 text-base font-semibold text-slate-100">
          Connect Canva
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          First sign in to FLONEX in this browser. Then sign in to canva.com with the same Gmail you already used.
          Do not use Continue with Google on the permission page — it often shows a white screen or 403.
        </p>
        <ol className="mt-4 space-y-3 text-sm text-slate-200">
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600/30 text-[11px] font-semibold text-violet-100">
              1
            </span>
            <span className="pt-0.5">
              Open Canva and sign in with Google. Leave that tab open when you see your homepage.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600/30 text-[11px] font-semibold text-violet-100">
              2
            </span>
            <span className="pt-0.5">Return here and click Continue. Canva should only ask you to Allow FLONEX.</span>
          </li>
        </ol>
        <div className="mt-5 flex flex-col gap-2">
          <a
            href={CANVA_LOGIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-900/40 bg-slate-950/60 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-violet-500/40 hover:text-white"
          >
            <LogIn className="h-4 w-4" />
            Open Canva login
          </a>
          <button
            type="button"
            onClick={() => void confirmConnect()}
            disabled={busy === "connect"}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-500/40 bg-gradient-to-r from-violet-600/40 via-indigo-600/30 to-fuchsia-600/30 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-violet-400/70 disabled:opacity-40"
          >
            {busy === "connect" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
            I&apos;m signed in — Continue
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
