"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Info,
  Link2,
  Loader2,
  PenTool,
  RefreshCw,
  Unlink,
  X,
  type LucideIcon,
} from "lucide-react";
import type { CanvaBridge, CanvaNotice } from "./useCanvaBridge";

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
      <button
        type="button"
        onClick={bridge.connect}
        disabled={Boolean(busy) || Boolean(unavailableReason)}
        title={unavailableReason ?? "Connect your Canva account"}
        className={OUTLINE_BUTTON}
      >
        {busy === "connect" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
        Connect Canva
      </button>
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
