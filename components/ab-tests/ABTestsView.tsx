"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { AlertTriangle, FlaskConical, Loader2, LogIn, Plus } from "lucide-react";
import type { ABTest } from "@/lib/abTests";
import { applyABTestWinner, fetchABTests } from "@/lib/abTestsClient";
import { ABTestCard } from "./ABTestCard";
import { StartABTestModal, productKey } from "./StartABTestModal";

interface ABTestsViewProps {
  /** false, пока Supabase восстанавливает сессию — не показываем «Sign in» раньше времени. */
  authReady: boolean;
  isSignedIn: boolean;
}

function EmptyState({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon: typeof FlaskConical;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 flex flex-col items-center text-center gap-3">
      <div className="h-12 w-12 rounded-full bg-slate-800/80 border border-slate-700/50 flex items-center justify-center text-slate-500">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-300">{title}</p>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">{text}</p>
      </div>
      {children}
    </div>
  );
}

function LoadingState() {
  return (
    <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 flex flex-col items-center gap-2">
      <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      <p className="text-xs text-slate-400">Loading A/B tests...</p>
    </div>
  );
}

export function ABTestsView({ authReady, isSignedIn }: ABTestsViewProps) {
  const [tests, setTests] = useState<ABTest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    fetchABTests()
      .then((loaded) => {
        if (cancelled) return;
        setTests(loaded);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load A/B tests");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, reloadKey]);

  const reload = () => {
    setIsLoading(true);
    setReloadKey((key) => key + 1);
  };

  const busyProductKeys = useMemo(
    () =>
      new Set(
        tests
          .filter((test) => test.status === "active")
          .map((test) => productKey(test.shopDomain, test.productId))
      ),
    [tests]
  );

  const closeModal = useCallback(() => setIsModalOpen(false), []);

  const handleStarted = (test: ABTest) => {
    setTests((prev) => [test, ...prev]);
    setIsModalOpen(false);
  };

  const handleApplyWinner = async (testId: string) => {
    const updated = await applyABTestWinner(testId);
    setTests((prev) => prev.map((test) => (test.id === updated.id ? updated : test)));
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <FlaskConical className="w-4 h-4 text-emerald-400" /> Image A/B Tests
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Compare your current Shopify image with a FLONEX generation and keep the winner.
            </p>
          </div>
          {isSignedIn && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-emerald-500 to-green-400 shadow-[0_0_25px_rgba(16,185,129,0.2)] transition hover:opacity-95"
            >
              <Plus className="w-4 h-4" />
              Start A/B Test
            </button>
          )}
        </div>

        {!authReady ? (
          <LoadingState />
        ) : !isSignedIn ? (
          <EmptyState
            icon={LogIn}
            title="Sign in to run A/B tests"
            text="Tests run against your connected Shopify store, so they need a FLONEX account."
          >
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-400 hover:opacity-95 text-xs font-semibold text-white shadow-[0_0_25px_rgba(16,185,129,0.2)] transition"
            >
              Sign In
            </Link>
          </EmptyState>
        ) : isLoading && tests.length === 0 ? (
          <LoadingState />
        ) : error ? (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
              <p className="text-xs text-rose-200 break-words">{error}</p>
            </div>
            <button
              type="button"
              onClick={reload}
              className="shrink-0 text-[11px] font-medium text-rose-200 hover:text-white"
            >
              Retry
            </button>
          </div>
        ) : tests.length === 0 ? (
          <EmptyState
            icon={FlaskConical}
            title="No A/B tests yet"
            text="Start a test to see whether a FLONEX image gets more clicks than your current product photo."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <AnimatePresence>
              {tests.map((test) => (
                <ABTestCard key={test.id} test={test} onApplyWinner={handleApplyWinner} />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <StartABTestModal
            busyProductKeys={busyProductKeys}
            onClose={closeModal}
            onStarted={handleStarted}
          />
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
