"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  CanvaClientError,
  createCanvaDesign,
  disconnectCanva,
  fetchCanvaConnection,
  importCanvaDesign,
  startCanvaOAuth,
  type CanvaConnection,
  type CanvaImportResult,
} from "@/lib/canvaClient";

/** Результат редиректа из Canva, прочитанный из query дашборда. */
export type CanvaReturnEvent =
  | { kind: "connected" }
  | { kind: "returned"; designId: string }
  | { kind: "error"; message: string };

export function parseCanvaReturn(params: URLSearchParams): CanvaReturnEvent | null {
  const status = params.get("canva");
  if (status === "connected") return { kind: "connected" };
  if (status === "returned") {
    const designId = params.get("design");
    return designId ? { kind: "returned", designId } : null;
  }
  if (status === "error") return { kind: "error", message: params.get("message") || "Canva вернула ошибку" };
  return null;
}

export type CanvaBusy = "connect" | "open" | "import" | "disconnect" | null;

const OAUTH_PENDING_KEY = "flonex:canva-oauth-pending";

function markOAuthPending() {
  try {
    sessionStorage.setItem(OAUTH_PENDING_KEY, "1");
  } catch {
    /* private mode */
  }
}

function clearOAuthPending() {
  try {
    sessionStorage.removeItem(OAUTH_PENDING_KEY);
  } catch {
    /* private mode */
  }
}

function wasOAuthPending(): boolean {
  try {
    return sessionStorage.getItem(OAUTH_PENDING_KEY) === "1";
  } catch {
    return false;
  }
}

export interface CanvaNotice {
  kind: "success" | "error" | "info";
  text: string;
  href?: string;
  hrefLabel?: string;
}

export interface CanvaDesignState {
  id: string;
  title: string | null;
  editUrl: string | null;
}

export interface OpenInCanvaOptions {
  title: string;
  width: number;
  height: number;
}

interface UseCanvaBridgeOptions {
  returnEvent: CanvaReturnEvent | null;
  onReturnHandled: () => void;
  onImported: (result: CanvaImportResult) => void;
}

function initialNotice(event: CanvaReturnEvent | null): CanvaNotice | null {
  if (event?.kind === "connected") return { kind: "success", text: "Canva connected" };
  if (event?.kind === "error") return { kind: "error", text: event.message };
  if (event?.kind === "returned") return { kind: "info", text: "Importing your design from Canva..." };
  return null;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function useCanvaBridge({ returnEvent, onReturnHandled, onImported }: UseCanvaBridgeOptions) {
  const [connection, setConnection] = useState<CanvaConnection | null>(null);
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [busy, setBusy] = useState<CanvaBusy>(() => (returnEvent?.kind === "returned" ? "import" : null));
  const [design, setDesign] = useState<CanvaDesignState | null>(() =>
    returnEvent?.kind === "returned" ? { id: returnEvent.designId, title: null, editUrl: null } : null
  );
  const [notice, setNotice] = useState<CanvaNotice | null>(() => initialNotice(returnEvent));
  const [connectDialogOpen, setConnectDialogOpen] = useState(false);
  const handledReturnRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetchCanvaConnection()
      .then((result) => {
        if (cancelled) return;
        setConnection(result);
        setUnavailableReason(result.configured === false ? result.reason ?? "Canva не настроена на этом сервере" : null);
        if (result.connected) {
          clearOAuthPending();
          return;
        }
        if (result.configured === false) {
          setNotice({
            kind: "error",
            text: result.reason ?? "Canva не настроена на этом сервере. Добавьте ключи и Redirect URL живого сайта.",
          });
          return;
        }
        if (wasOAuthPending() && !returnEvent) {
          setNotice({
            kind: "info",
            text: "If Canva showed a white screen after Google, you are already signed in. Click Connect Canva again — you should only see Allow.",
          });
        }
      })
      .catch((error) => {
        if (cancelled) return;
        const message = errorMessage(error, "Canva недоступна");
        setConnection({ connected: false, displayName: null, connectedAt: null });
        setUnavailableReason(message);
        setNotice({ kind: "error", text: message });
      });
    return () => {
      cancelled = true;
    };
  }, [returnEvent]);

  const handleNotConnected = (error: unknown) => {
    if (error instanceof CanvaClientError && error.code === "not_connected") {
      setConnection({ connected: false, displayName: null, connectedAt: null });
    }
  };

  const performImport = async (designId: string) => {
    try {
      const result = await importCanvaDesign(designId);
      setDesign((current) => (current?.id === designId ? { ...current, title: result.title } : current));
      setNotice({
        kind: "success",
        text: `Imported${result.title ? ` “${result.title}”` : ""} from Canva into your generations`,
        href: result.imageUrl,
        hrefLabel: "View image",
      });
      onImported(result);
    } catch (error) {
      handleNotConnected(error);
      setNotice({ kind: "error", text: errorMessage(error, "Не удалось импортировать дизайн из Canva") });
    } finally {
      setBusy(null);
    }
  };

  const handleReturn = useEffectEvent((event: CanvaReturnEvent) => {
    onReturnHandled();
    if (event.kind === "connected") clearOAuthPending();
    if (event.kind === "returned") void performImport(event.designId);
  });

  useEffect(() => {
    if (!returnEvent || handledReturnRef.current) return;
    handledReturnRef.current = true;
    handleReturn(returnEvent);
  }, [returnEvent]);

  const openConnectDialog = () => {
    setNotice(null);
    setConnectDialogOpen(true);
  };

  const closeConnectDialog = () => {
    if (busy === "connect") return;
    setConnectDialogOpen(false);
  };

  /** OAuth только после входа на canva.com — иначе Google SSO с authorize даёт белый экран. */
  const confirmConnect = async () => {
    setBusy("connect");
    setNotice(null);
    try {
      const { url } = await startCanvaOAuth();
      markOAuthPending();
      window.location.assign(url);
    } catch (error) {
      setNotice({ kind: "error", text: errorMessage(error, "Не удалось начать подключение Canva") });
      setBusy(null);
    }
  };

  /** Вкладку открываем синхронно в обработчике клика, иначе её заблокирует браузер. */
  const openInCanva = async (getImage: () => Promise<Blob>, options: OpenInCanvaOptions) => {
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    setBusy("open");
    setNotice(null);

    try {
      const image = await getImage();
      const link = await createCanvaDesign(image, options);
      setDesign({ id: link.designId, title: link.title, editUrl: link.editUrl });
      if (tab) {
        tab.location.href = link.editUrl;
        setNotice({
          kind: "info",
          text: "Opened in Canva in a new tab. When you're done, click Return in Canva or Import edits here.",
        });
      } else {
        setNotice({ kind: "info", text: "Design created in Canva.", href: link.editUrl, hrefLabel: "Open editor" });
      }
    } catch (error) {
      tab?.close();
      handleNotConnected(error);
      setNotice({ kind: "error", text: errorMessage(error, "Не удалось открыть дизайн в Canva") });
    } finally {
      setBusy(null);
    }
  };

  const importDesign = () => {
    if (!design) return;
    setBusy("import");
    setNotice({ kind: "info", text: "Exporting your design from Canva..." });
    void performImport(design.id);
  };

  const disconnect = async () => {
    setBusy("disconnect");
    try {
      setConnection(await disconnectCanva());
      setDesign(null);
      setNotice({ kind: "info", text: "Canva disconnected" });
    } catch (error) {
      setNotice({ kind: "error", text: errorMessage(error, "Не удалось отключить Canva") });
    } finally {
      setBusy(null);
    }
  };

  return {
    connection,
    unavailableReason,
    busy,
    design,
    notice,
    connect: openConnectDialog,
    confirmConnect,
    connectDialogOpen,
    closeConnectDialog,
    openInCanva,
    importDesign,
    disconnect,
    dismissNotice: () => setNotice(null),
  };
}

export type CanvaBridge = ReturnType<typeof useCanvaBridge>;
