"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { 
  Sparkles, 
  Image as ImageIcon, 
  Layers, 
  Video, 
  Upload, 
  Sliders, 
  Store, 
  BarChart3, 
  Share2, 
  Zap, 
  CheckCircle2, 
  ArrowRight,
  Loader2,
  Download,
  History,
  Wand2,
  ChevronDown,
  Check, 
  AlertTriangle,
  LogOut,
  Send,
  Box,
  Calendar,
  LayoutGrid,
  LayoutTemplate
} from "lucide-react";
import { CalendarView } from "@/components/calendar/CalendarView";
import { ProductsStoresView } from "@/components/stores/ProductsStoresView";
import { ABTestsView } from "@/components/ab-tests/ABTestsView";
import { BannerStudioView } from "@/components/banner-studio/BannerStudioView";
import { GenerationsView } from "@/components/generations/GenerationsView";
import { ImageTo3DTab } from "@/components/3d/ImageTo3DTab";
import { BrandMark } from "@/components/landing/BrandMark";
import { GlassTabButton, GLASS_TAB_GROUP } from "@/components/ui/GlassTabButton";
import { PublishModal, type PublishMedia } from "@/components/social/PublishModal";
import { SocialAccounts, type SocialNotice } from "@/components/social/SocialAccounts";
import { findSocialPlatform, isSocialPlatform, type SocialPlatform } from "@/lib/social";
import { uploadProductImage } from "@/lib/uploadImage";
import { formatSupabaseError, isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  CATEGORIES,
  DEFAULT_CATEGORY,
  findCategory,
  type Category,
} from "@/lib/categories";
import {
  CREDIT_COSTS,
  CREDIT_PACKS,
  DEFAULT_CREDIT_BALANCE,
  DEFAULT_CREDIT_PACK,
  PLAN_LIMITS,
  PLAN_PRICES,
  PLAN_RANK,
  creditCap,
  isPlanTier,
  stripePublishableKey,
  type PaidPlanTier,
  type PlanTier,
} from "@/lib/credits";
import { sessionFetch } from "@/lib/sessionFetch";
import { SiteFooter } from "@/components/legal/SiteFooter";

const CHECKOUT_SESSION_KEY = "flonex_checkout_session";

function pendingCheckoutSessionId(): string | null {
  if (typeof window === "undefined") return null;
  const fromUrl = new URLSearchParams(window.location.search).get("session_id");
  if (fromUrl?.trim()) return fromUrl.trim();
  try {
    return sessionStorage.getItem(CHECKOUT_SESSION_KEY);
  } catch {
    return null;
  }
}

interface GenerationItem {
  id: string;
  original_image_url: string;
  result_image_url: string;
  created_at: string;
  product_name?: string | null;
}

/** Разделы сайдбара, у которых есть собственный рабочий экран. */
type WorkspaceView =
  | "create"
  | "banner-studio"
  | "generations"
  | "stores"
  | "ab-tests"
  | "social"
  | "calendar";

const WORKSPACE_HEADERS: Record<WorkspaceView, { title: string; subtitle: string }> = {
  create: {
    title: "Content Studio",
    subtitle: "Generate studio-quality media & publish in 1 click",
  },
  "banner-studio": {
    title: "Banner & Infographic Studio",
    subtitle: "Compose promo banners with badges, prices and text, then export ready-to-post images",
  },
  generations: {
    title: "Generations",
    subtitle: "All photos, videos, banners and 3D models saved from FLONEX",
  },
  stores: {
    title: "E-Commerce Stores",
    subtitle:
      "Connect your e-commerce platforms to automatically push AI generations directly to your store catalogs.",
  },
  "ab-tests": {
    title: "A/B Tests & CTR",
    subtitle: "Compare product images on live traffic and ship the winner to Shopify",
  },
  social: {
    title: "Social Auto-Publish",
    subtitle: "Connect accounts, pick a generation, and publish",
  },
  calendar: {
    title: "Calendar & Content Planner",
    subtitle: "Plan social posts and Shopify products on a month or week grid",
  },
};

function isWorkspaceView(value: string | null): value is WorkspaceView {
  return (
    value === "create" ||
    value === "banner-studio" ||
    value === "generations" ||
    value === "stores" ||
    value === "ab-tests" ||
    value === "social" ||
    value === "calendar"
  );
}

function workspacePath(view: WorkspaceView): string {
  return view === "create" ? "/studio" : `/studio?view=${view}`;
}

function keepWorkspacePath(): string {
  const view = new URLSearchParams(window.location.search).get("view");
  return isWorkspaceView(view) ? workspacePath(view) : "/studio";
}

function isVideoMediaUrl(url: string): boolean {
  const clean = url.split("?")[0].toLowerCase();
  return (
    clean.endsWith(".mp4") ||
    clean.endsWith(".webm") ||
    clean.endsWith(".mov")
  );
}

export default function FlonexDashboard() {
  const [activeView, setActiveView] = useState<WorkspaceView>("create");
  const [contentType, setContentType] = useState<"photo" | "card" | "video" | "3d">("photo");
  const [aspectRatio, setAspectRatio] = useState("3:4");
  const [style, setStyle] = useState("commercial");
  
  // Кредиты
  const [credits, setCredits] = useState<number | null>(null);
  const [planTier, setPlanTier] = useState<PlanTier>("free");
  const [isBuyingCredits, setIsBuyingCredits] = useState(false);
  const creditsFetchGen = useRef(0);

  // Данные товара
  const [productName, setProductName] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<Category>(DEFAULT_CATEGORY);
  const [selectedOptionId, setSelectedOptionId] = useState(DEFAULT_CATEGORY.options[0].id);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisNotice, setAnalysisNotice] = useState<string | null>(null);

  // Выбранный подвариант съёмки внутри категории
  const selectedOption =
    selectedCategory.options.find((option) => option.id === selectedOptionId) ??
    selectedCategory.options[0];

  // Смена категории всегда сбрасывает подвариант на первый доступный
  const changeCategory = (category: Category) => {
    setSelectedCategory(category);
    setSelectedOptionId(category.options[0].id);
  };

  // Состояния файлов
  const [uploadedPublicUrl, setUploadedPublicUrl] = useState<string | null>(null);
const [previewUrl, setPreviewUrl] = useState<string | null>(null);
const [isUploading, setIsUploading] = useState(false);
  // Состояния AI
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [generatedIsVideo, setGeneratedIsVideo] = useState(false);

  // Публикация в соцсети
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const [publishTarget, setPublishTarget] = useState<SocialPlatform | null>(null);
  const [socialNotice, setSocialNotice] = useState<SocialNotice | null>(null);

  const openPublishModal = (platform?: SocialPlatform) => {
    setPublishTarget(platform ?? null);
    setIsPublishOpen(true);
  };

  const openWorkspace = (view: WorkspaceView) => {
    setActiveView(view);
    window.history.replaceState(null, "", workspacePath(view));
  };

  /**
   * Из OAuth-диалога Meta пользователь возвращается редиректом на «/studio», а
   * результат подключения лежит в query. Читаем его после монтирования:
   * `useSearchParams` потребовал бы обернуть страницу в Suspense (иначе сборка
   * падает на пререндере), а `window` на сервере недоступен.
   */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const social = params.get("social");
    const shopify = params.get("shopify");
    const connected = params.get("connected");
    const view = params.get("view") || params.get("tab");

    if (isWorkspaceView(view)) {
      setActiveView(view);
    }

    if (connected === "tiktok") {
      setActiveView("social");
      if (social !== "error") {
        setSocialNotice({
          kind: "success",
          text: "TikTok подключён",
        });
      }
      if (!social) {
        window.history.replaceState(null, "", workspacePath("social"));
        return;
      }
    }

    if (shopify) {
      setActiveView("stores");
      const shop = params.get("shop");
      const message = params.get("message");
      setSocialNotice({
        kind: shopify === "connected" ? "success" : "error",
        text:
          shopify === "connected"
            ? `Shopify подключён${shop ? `: ${shop}` : ""}`
            : message || "Не удалось подключить Shopify",
      });
      window.history.replaceState(null, "", workspacePath("stores"));
      return;
    }

    if (!social) {
      if (isWorkspaceView(view) && view !== "create") {
        window.history.replaceState(null, "", workspacePath(view));
      }
      return;
    }

    if (params.get("view") === "social") {
      setActiveView("social");
    }

    const message = params.get("message");

    if (social === "connected") {
      const connectedTitles = (params.get("accounts") ?? "")
        .split(",")
        .filter(isSocialPlatform)
        .map((platform) => findSocialPlatform(platform).title);
      const page = params.get("page");

      setSocialNotice({
        kind: "success",
        text: [
          connectedTitles.length > 0
            ? `Подключено: ${connectedTitles.join(", ")}${page ? ` — страница «${page}»` : ""}`
            : "Подключение выполнено",
          message,
        ]
          .filter(Boolean)
          .join(". "),
      });
    } else {
      setSocialNotice({
        kind: "error",
        text: message || "Не удалось подключить аккаунт",
      });
    }

    window.history.replaceState(null, "", workspacePath("social"));
  }, []);

  // История генераций
  const [history, setHistory] = useState<GenerationItem[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [supabaseStatus, setSupabaseStatus] = useState<"checking" | "ok" | "error">("checking");
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Промпт и AI Idea
  const [customPrompt, setCustomPrompt] = useState("");
  const [isSuggestingPrompt, setIsSuggestingPrompt] = useState(false);
  const [ideaError, setIdeaError] = useState<string | null>(null);
  const ideaRequestRef = useRef(false);

  // Выбранный подвариант всегда попадает в промпт как основа сцены,
  // а текст из поля Prompt уточняет её.
  const buildPrompt = () => {
    const subject = productName.trim() || "the product";
    const scene = `${selectedOption.title}: ${subject}, ${selectedOption.prompt}`;
    const extra = customPrompt.trim();

    return extra
      ? `${scene}. ${extra}`
      : `${scene}. Commercial ${style} style, professional studio lighting, photorealistic.`;
  };

  const handleGenerateIdea = async () => {
    if (ideaRequestRef.current || isSuggestingPrompt) return;

    ideaRequestRef.current = true;
    setIsSuggestingPrompt(true);
    setIdeaError(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30_000);

    try {
      const res = await fetch("/api/suggest-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contentType,
          style,
          productName,
          category: selectedCategory.title,
          shotType: selectedOption.title,
          shotTypePrompt: selectedOption.prompt,
          imageUrl: uploadedPublicUrl,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        prompt?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Server status: ${res.status}`);
      }

      if (data.prompt) {
        setCustomPrompt(data.prompt);
      } else {
        throw new Error("AI Idea returned an empty prompt");
      }
    } catch (err) {
      const timedOut = err instanceof DOMException && err.name === "AbortError";
      setIdeaError(
        timedOut
          ? "AI Idea timed out. Try again in a moment."
          : "AI Idea could not generate a prompt. Try again."
      );
      console.error("Idea generation error:", err);
    } finally {
      window.clearTimeout(timeoutId);
      ideaRequestRef.current = false;
      setIsSuggestingPrompt(false);
    }
  };

  // Загружаем историю из Supabase при старте
  useEffect(() => {
    fetchHistory();
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthReady(true);
      return;
    }

    let cancelled = false;

    const applyUser = (nextUser: User | null) => {
      if (!cancelled) {
        setUser(nextUser);
        setAuthReady(true);
        if (nextUser) {
          void fetchCredits(nextUser.id);
        } else {
          setCredits(null);
          setPlanTier("free");
        }
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      applyUser(session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user ?? null);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get("checkout");
    const sessionId = params.get("session_id")?.trim();
    if (checkout === "success" && sessionId) {
      try {
        sessionStorage.setItem(CHECKOUT_SESSION_KEY, sessionId);
      } catch {
        /* ignore quota */
      }
      return;
    }
    if (checkout === "canceled") {
      try {
        sessionStorage.removeItem(CHECKOUT_SESSION_KEY);
      } catch {
        /* ignore */
      }
      window.history.replaceState({}, "", keepWorkspacePath());
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    const sessionId = pendingCheckoutSessionId();
    if (!sessionId) return;

    let cancelled = false;

    const clearPending = () => {
      try {
        sessionStorage.removeItem(CHECKOUT_SESSION_KEY);
      } catch {
        /* ignore quota */
      }
      window.history.replaceState({}, "", keepWorkspacePath());
    };

    const confirmCheckout = async () => {
      for (let attempt = 0; attempt < 3 && !cancelled; attempt += 1) {
        try {
          const res = await sessionFetch("/api/checkout/confirm", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }),
            timeoutMs: 12_000,
          });
          const data = (await res.json()) as {
            planTier?: string;
            creditsBalance?: number;
            error?: string | Record<string, unknown>;
          };
          if (res.ok && typeof data.creditsBalance === "number") {
            creditsFetchGen.current += 1;
            if (isPlanTier(data.planTier)) setPlanTier(data.planTier);
            setCredits(data.creditsBalance);
            clearPending();
            return;
          }
          if (res.status !== 409 && attempt === 2) {
            console.warn("[checkout] confirm gave up", data.error);
            break;
          }
        } catch (error) {
          console.warn("[checkout] confirm failed", error);
        }
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
      if (!cancelled) {
        clearPending();
        void fetchCredits(user.id);
      }
    };

    void confirmCheckout();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setIsBuyingCredits(false);
      if (user?.id) void fetchCredits(user.id);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [user?.id]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  const userLabel =
    (typeof user?.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
    (typeof user?.user_metadata?.name === "string" && user.user_metadata.name) ||
    user?.email ||
    "Account";

  const fetchHistory = async () => {
    if (!isSupabaseConfigured) {
      const message = formatSupabaseError("Cannot load history");
      console.error("History fetch error:", message);
      setHistoryError(message);
      setSupabaseStatus("error");
      return;
    }

    const { data, error } = await supabase
      .from("generations")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(12);

    if (error) {
      const message = formatSupabaseError(error);
      console.error("History fetch error:", message);
      setHistoryError(message);
      setSupabaseStatus("error");
      return;
    }

    setHistoryError(null);
    setSupabaseStatus("ok");
    setHistory(data ?? []);
  };

  const fetchCredits = async (userId: string) => {
    if (!isSupabaseConfigured) return;
    const gen = ++creditsFetchGen.current;

    const applyRow = (row: { credits_balance?: unknown; credits?: unknown; plan_tier?: unknown } | null) => {
      if (gen !== creditsFetchGen.current) return;
      if (isPlanTier(row?.plan_tier)) setPlanTier(row.plan_tier);
      const balance =
        typeof row?.credits_balance === "number"
          ? row.credits_balance
          : typeof row?.credits === "number"
            ? row.credits
            : null;
      if (typeof balance === "number") setCredits(balance);
    };

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("credits_balance, credits, plan_tier")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        console.error("Credits fetch error:", formatSupabaseError(error));
        return;
      }

      if (data) {
        applyRow(data);
        return;
      }

      const { error: upsertError } = await supabase.from("profiles").upsert(
        {
          id: userId,
          plan_tier: "free",
          credits: DEFAULT_CREDIT_BALANCE,
          credits_balance: DEFAULT_CREDIT_BALANCE,
        },
        { onConflict: "id", ignoreDuplicates: true }
      );

      if (upsertError && upsertError.code !== "23505") {
        console.error("Profile create error:", formatSupabaseError(upsertError));
        return;
      }

      const { data: existing } = await supabase
        .from("profiles")
        .select("credits_balance, credits, plan_tier")
        .eq("id", userId)
        .maybeSingle();

      applyRow(existing);
      if (gen === creditsFetchGen.current && existing == null) {
        setCredits(DEFAULT_CREDIT_BALANCE);
      }
    } catch (error) {
      console.error("Credits fetch error:", error);
    }
  };

  const handleBuyCredits = async (
    pack: (typeof CREDIT_PACKS)[number] = DEFAULT_CREDIT_PACK
  ) => {
    if (!user) {
      alert("Sign in to buy credits.");
      return;
    }

    if (!stripePublishableKey) {
      alert("Stripe не настроен: добавьте NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.");
      return;
    }

    setIsBuyingCredits(true);

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          credits: pack.credits,
          priceAmount: pack.priceAmount,
        }),
        signal: AbortSignal.timeout(20_000),
      });

      const data = (await res.json()) as { url?: string; error?: string };

      if (!res.ok || !data.url) {
        throw new Error(data.error || `Checkout status ${res.status}`);
      }

      window.location.assign(data.url);
    } catch (err) {
      console.error("Checkout error:", err);
      alert(
        "Не удалось открыть оплату: " +
          (err instanceof Error ? err.message : "unknown error")
      );
    } finally {
      setIsBuyingCredits(false);
    }
  };

  const handleBuyPlan = async (tier: PaidPlanTier) => {
    if (!user) {
      alert("Sign in to subscribe.");
      return;
    }

    if (!stripePublishableKey) {
      alert("Stripe не настроен: добавьте NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.");
      return;
    }

    if (PLAN_RANK[planTier] >= PLAN_RANK[tier]) {
      return;
    }

    setIsBuyingCredits(true);

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          planTier: tier,
        }),
        signal: AbortSignal.timeout(20_000),
      });

      const data = (await res.json()) as { url?: string; error?: string };

      if (!res.ok || !data.url) {
        throw new Error(data.error || `Checkout status ${res.status}`);
      }

      window.location.assign(data.url);
    } catch (err) {
      console.error("Plan checkout error:", err);
      alert(
        "Не удалось открыть оплату тарифа: " +
          (err instanceof Error ? err.message : "unknown error")
      );
    } finally {
      setIsBuyingCredits(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select an image file.");
      e.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert("Image is too large. Maximum size is 10MB.");
      e.target.value = "";
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    const localPreviewUrl = URL.createObjectURL(file);
    setPreviewUrl(localPreviewUrl);
    setUploadedPublicUrl(null);
    setGeneratedImage(null);
    setGeneratedIsVideo(false);
    setAnalysisNotice(null);
    setIsUploading(true);
    setIsAnalyzing(true);

    try {
      const publicUrl = await uploadProductImage(file);
      setUploadedPublicUrl(publicUrl);
    } catch (err) {
      const message = formatSupabaseError(err);
      console.error("Image upload failed:", message);
      setUploadedPublicUrl(null);
      setIsUploading(false);
      setIsAnalyzing(false);
      e.target.value = "";
      alert(`Ошибка загрузки: ${message}`);
      return;
    }

    setIsUploading(false);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/analyze-product", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        productName?: string;
        categoryId?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Server status ${res.status}`);
      }

      if (data.productName) {
        setProductName(data.productName);
      }

      if (data.categoryId) {
        const foundCategory = findCategory(data.categoryId);
        if (foundCategory) {
          changeCategory(foundCategory);
        }
      }
    } catch (err) {
      console.error("Product analysis failed:", err);
      setAnalysisNotice(
        "AI naming is busy right now. The photo is saved — type the product title yourself and continue."
      );
    } finally {
      setIsAnalyzing(false);
      e.target.value = "";
    }
  };

  const generationCost =
    contentType === "video" ? CREDIT_COSTS.GENERATION_VIDEO : CREDIT_COSTS.GENERATION_PHOTO;
  const plan = PLAN_LIMITS[planTier];

  const handleGenerate = async () => {
    if (!uploadedPublicUrl) {
      alert("Пожалуйста, сначала загрузите фото товара!");
      return;
    }

    if (!user) {
      alert("Войдите в аккаунт, чтобы генерировать контент.");
      return;
    }

    if (contentType === "video" && !plan.allowVideo) {
      alert("Motion Video доступно на тарифах Pro и Scale.");
      return;
    }

    if ((credits ?? 0) < generationCost) {
      alert(`Недостаточно кредитов: нужно ${generationCost}, на балансе ${credits ?? 0}.`);
      return;
    }

    setIsGenerating(true);

    try {
      const isVideoMode = contentType === "video";
      const endpoint = isVideoMode
        ? "/api/generate-video"
        : "/api/generate-image";

      const res = await sessionFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: buildPrompt(),
          image_url: uploadedPublicUrl,
          aspect_ratio: aspectRatio,
          style,
          productName,
          category: selectedCategory.id,
          contentType,
          shotType: selectedOption.id,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        resultUrl?: string;
        image?: { url?: string };
        video?: { url?: string };
        generation?: GenerationItem;
        creditsBalance?: number;
      };
      const resultUrl =
        data.resultUrl || data.image?.url || data.video?.url;

      if (data.success && resultUrl) {
        setGeneratedImage(resultUrl);
        setGeneratedIsVideo(isVideoMode || isVideoMediaUrl(resultUrl));
        if (typeof data.creditsBalance === "number") setCredits(data.creditsBalance);

        const savedGeneration = data.generation;
        if (savedGeneration) {
          setHistory((prev) => {
            const exists = prev.some((item) => item.id === savedGeneration.id);
            if (exists) return prev;
            return [savedGeneration, ...prev].slice(0, 12);
          });
        } else {
          fetchHistory();
        }
      } else {
        alert("Ошибка генерации: " + (data.error || "Неизвестная ошибка"));
      }
    } catch (err) {
      console.error(err);
      alert("Произошла ошибка при отправке запроса на сервер");
    } finally {
      setIsGenerating(false);
    }
  };

  const workspaceHeader = WORKSPACE_HEADERS[activeView];

  const publishMedia: PublishMedia | null = generatedImage
    ? { url: generatedImage, type: generatedIsVideo ? "video" : "image" }
    : null;

  return (
    <div className="flex h-screen bg-[#0A0C0E] text-slate-100 font-sans antialiased overflow-hidden">
      {/* SIDEBAR */}
      <aside className="w-64 border-r border-white/10 bg-[#0A0C0E]/60 backdrop-blur-md flex flex-col justify-between p-4">
        <div>
          <div className="px-2 py-3 mb-6">
            <BrandMark href={null} subtitle="AI CMO Engine" titleAs="h1" />
          </div>

          {/* NAVIGATION */}
          <nav className={`${GLASS_TAB_GROUP} space-y-1 p-1`}>
            <GlassTabButton
              active={activeView === "create"}
              layoutId="sidebarActive"
              stretch
              onClick={() => openWorkspace("create")}
            >
              <Sparkles className="w-4 h-4" />
              Create Content
            </GlassTabButton>
            <GlassTabButton
              active={activeView === "banner-studio"}
              layoutId="sidebarActive"
              stretch
              onClick={() => openWorkspace("banner-studio")}
            >
              <LayoutTemplate className="w-4 h-4" />
              Banner Studio
            </GlassTabButton>
            <GlassTabButton
              active={activeView === "generations"}
              layoutId="sidebarActive"
              stretch
              onClick={() => openWorkspace("generations")}
            >
              <LayoutGrid className="w-4 h-4" />
              Generations
            </GlassTabButton>
            <GlassTabButton
              active={activeView === "stores"}
              layoutId="sidebarActive"
              stretch
              onClick={() => openWorkspace("stores")}
            >
              <Store className="w-4 h-4" />
              Products & Stores
            </GlassTabButton>
            <GlassTabButton
              active={activeView === "ab-tests"}
              layoutId="sidebarActive"
              stretch
              onClick={() => openWorkspace("ab-tests")}
            >
              <BarChart3 className="w-4 h-4" />
              A/B Tests & CTR
            </GlassTabButton>
            <GlassTabButton
              active={activeView === "calendar"}
              layoutId="sidebarActive"
              stretch
              onClick={() => openWorkspace("calendar")}
            >
              <Calendar className="w-4 h-4" />
              Calendar
            </GlassTabButton>
            <GlassTabButton
              active={activeView === "social"}
              layoutId="sidebarActive"
              stretch
              onClick={() => openWorkspace("social")}
            >
              <Share2 className="w-4 h-4" />
              Social Auto-Publish
            </GlassTabButton>
          </nav>
        </div>

        <div>
        {/* CREDITS WIDGET */}
        <div className="p-3.5 rounded-xl bg-[#1F4037] border border-white/10">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-400 font-medium">
              Credits · {planTier === "free" ? "Free" : planTier === "pro" ? "Pro" : "Scale"}
            </span>
            <span className="text-xs font-bold text-amber-400 flex items-center gap-1">
              {isBuyingCredits ? (
                <Loader2 className="w-3 h-3 animate-spin text-amber-400" />
              ) : (
                <Zap className="w-3 h-3 fill-amber-400" />
              )}
              {credits ?? "—"}
            </span>
          </div>
          <div className="w-full bg-black/25 h-1.5 rounded-full overflow-hidden mb-3">
            <div 
              className="bg-gradient-to-r from-emerald-500 to-green-400 h-full transition-all duration-300"
              style={{ width: `${Math.min(100, ((credits ?? 0) / creditCap(planTier)) * 100)}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {CREDIT_PACKS.map((pack) => (
              <button
                key={pack.credits}
                type="button"
                onClick={() => handleBuyCredits(pack)}
                disabled={isBuyingCredits}
                className="px-1.5 py-1.5 rounded-lg bg-black/20 hover:bg-emerald-600/30 border border-white/10 hover:border-emerald-500/40 text-[10px] font-semibold text-slate-300 hover:text-white transition disabled:opacity-50"
              >
                {`${pack.credits} · ${pack.priceLabel}`}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
            {(Object.keys(PLAN_PRICES) as PaidPlanTier[]).map((tier) => {
              const plan = PLAN_PRICES[tier];
              const current = planTier === tier;
              const locked = PLAN_RANK[planTier] >= PLAN_RANK[tier];
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleBuyPlan(tier)}
                  disabled={isBuyingCredits || locked}
                  className="px-1.5 py-1.5 rounded-lg bg-black/20 hover:bg-emerald-600/30 border border-white/10 hover:border-emerald-500/40 text-[10px] font-semibold text-slate-300 hover:text-white transition disabled:opacity-50"
                >
                  {current ? `${plan.name} · current` : `${plan.name} · ${plan.priceLabel}`}
                </button>
              );
            })}
          </div>
        </div>
        <SiteFooter compact showHome={false} />
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <main className="flex-1 flex flex-col overflow-y-auto bg-[#0A0C0E]">
        {/* HEADER */}
        <header className="h-16 border-b border-white/10 px-8 flex items-center justify-between bg-[#0A0C0E]/80 backdrop-blur-md sticky top-0 z-10">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">{workspaceHeader.title}</h2>
            <p className="text-xs text-slate-400">{workspaceHeader.subtitle}</p>
          </div>
          <div className="flex items-center gap-3">
            {!authReady ? (
              <span className="inline-flex items-center px-3 py-1.5 text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              </span>
            ) : user ? (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-lg bg-slate-800/60 border border-slate-700/80">
                  <div className="h-7 w-7 rounded-md bg-gradient-to-tr from-emerald-500 to-green-400 flex items-center justify-center text-xs font-bold text-white">
                    {userLabel.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-xs text-slate-200 max-w-[180px] truncate">
                    {userLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/60 transition inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/60 transition"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-emerald-500 to-green-400 hover:opacity-95 transition"
                >
                  Sign Up
                </Link>
              </>
            )}
            {supabaseStatus === "error" ? (
              <span
                title={historyError ?? undefined}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Supabase Unreachable
              </span>
            ) : supabaseStatus === "ok" ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <CheckCircle2 className="w-3.5 h-3.5" /> Supabase Storage Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-500/10 text-slate-400 border border-slate-500/20">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking Supabase...
              </span>
            )}
          </div>
        </header>

        {activeView === "stores" && (
          <div className="p-8 max-w-6xl mx-auto w-full">
            <ProductsStoresView
              isSignedIn={Boolean(user)}
              userId={user?.id ?? null}
              productName={productName}
              notice={socialNotice}
            />
          </div>
        )}

        {activeView === "banner-studio" && <BannerStudioView />}

        {activeView === "generations" && (
          <GenerationsView
            onCreate={() => openWorkspace("create")}
            onPublish={(media, name) => {
              if (name) setProductName(name);
              setGeneratedImage(media.url);
              setGeneratedIsVideo(media.type === "video");
              openPublishModal();
            }}
          />
        )}

        {activeView === "ab-tests" && (
          <div className="p-8 max-w-6xl mx-auto w-full">
            <ABTestsView authReady={authReady} isSignedIn={Boolean(user)} />
          </div>
        )}

        {activeView === "calendar" && (
          <CalendarView
            userId={user?.id ?? null}
            productName={productName}
            notice={socialNotice && activeView === "calendar" ? socialNotice : null}
            onOpenStores={() => openWorkspace("stores")}
          />
        )}

        {/* SOCIAL AUTO-PUBLISH */}
        {activeView === "social" && (
          <div className="p-8 max-w-6xl mx-auto w-full">
            <SocialAccounts
              isSignedIn={Boolean(user)}
              notice={socialNotice}
              onPublishRequest={openPublishModal}
            />
          </div>
        )}

        {/* WORKSPACE CONTENT — остаётся в DOM, чтобы загруженное фото и промпт
            не сбрасывались при переключении разделов сайдбара */}
        <div
          className={`p-8 max-w-6xl mx-auto w-full space-y-8 ${
            activeView === "create" ? "" : "hidden"
          }`}
        >
          
          {/* TYPE SELECTOR TOGGLE */}
          <div className="flex justify-center">
            <div className={`${GLASS_TAB_GROUP} inline-flex flex-wrap justify-center gap-1 p-1.5`}>
              <GlassTabButton
                active={contentType === "photo"}
                layoutId="topTabActive"
                onClick={() => setContentType("photo")}
              >
                <ImageIcon className="w-4 h-4" /> AI Photo
              </GlassTabButton>
              <GlassTabButton
                active={contentType === "card"}
                layoutId="topTabActive"
                onClick={() => setContentType("card")}
              >
                <Layers className="w-4 h-4" /> E-Com Card Mode
              </GlassTabButton>
              <GlassTabButton
                active={contentType === "video"}
                layoutId="topTabActive"
                onClick={() => {
                  if (!plan.allowVideo) {
                    alert("Motion Video доступно на тарифах Pro и Scale.");
                    return;
                  }
                  setContentType("video");
                }}
              >
                <Video className="w-4 h-4" /> Motion Video
              </GlassTabButton>
              <GlassTabButton
                active={contentType === "3d"}
                layoutId="topTabActive"
                onClick={() => {
                  if (!plan.allow3D) {
                    alert("3D-модели доступны на тарифах Pro и Scale.");
                    return;
                  }
                  setContentType("3d");
                }}
              >
                <Box className="w-4 h-4" /> Image to 3D
              </GlassTabButton>
            </div>
          </div>

          {/* IMAGE TO 3D */}
          <div className={contentType === "3d" ? "" : "hidden"}>
            <ImageTo3DTab
              latestImageUrl={
                uploadedPublicUrl ||
                (generatedImage && !generatedIsVideo ? generatedImage : null)
              }
              productName={productName}
              credits={credits ?? 0}
              planAllows3D={plan.allow3D}
              creditCost={CREDIT_COSTS.GENERATION_3D}
              onCreditsChange={setCredits}
              onPublish={(media) => {
                setGeneratedImage(media.url);
                setGeneratedIsVideo(media.type === "video");
                openPublishModal();
              }}
            />
          </div>

          {/* MAIN GENERATOR GRID */}
          <div
            className={`grid grid-cols-1 lg:grid-cols-12 gap-8 items-start ${
              contentType === "3d" ? "hidden" : ""
            }`}
          >
            
            {/* UPLOAD & CONTROLS (LEFT - 7 COLS) */}
            <div className="lg:col-span-7 space-y-6">
              
              {/* UPLOAD BOX */}
              {/* UPLOAD BOX */}
<div className="border-2 border-dashed border-white/10 hover:border-emerald-500/50 bg-[#121619] rounded-2xl p-6 text-center transition-colors">
  {isUploading ? (
    <div className="flex flex-col items-center gap-2 text-emerald-400">
      <Loader2 className="w-8 h-8 animate-spin" />
      <span className="text-sm font-medium">Uploading photo...</span>
    </div>
  ) : previewUrl ? (
    <div className="relative w-full h-52 rounded-lg overflow-hidden group">
      <img
        src={previewUrl}
        alt="Product"
        className="w-full h-full object-contain"
      />

      {isAnalyzing && (
        <div className="absolute inset-0 bg-slate-950/70 flex items-center justify-center text-xs text-emerald-400 font-medium gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>AI is detecting product details...</span>
        </div>
      )}

      <label className="absolute inset-0 bg-slate-950/70 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity text-sm text-white font-medium">
        Change Product Photo
        <input
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          className="hidden"
        />
      </label>
    </div>
  ) : (
    <label className="flex flex-col items-center justify-center gap-2 cursor-pointer py-4">
      <div className="p-3 bg-slate-800/80 rounded-full text-emerald-400">
        <Upload className="w-6 h-6" />
      </div>
      <p className="text-sm font-medium text-slate-200">Drop product photo here</p>
      <p className="text-xs text-slate-500">PNG, JPG up to 10MB</p>
      <input
        type="file"
        accept="image/*"
        onChange={handleImageUpload}
        className="hidden"
      />
    </label>
  )}
</div>
              {analysisNotice && (
                <p className="text-xs text-amber-300/90 px-1">{analysisNotice}</p>
              )}

              {/* PRODUCT INFO BLOCK (THIS IS) */}
              <div className="bg-[#1F4037] border border-white/10 rounded-2xl p-5 space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800/80 pb-2">
                  <span className="text-xs italic text-slate-400 font-serif">This is</span>
                  <span className="text-xs font-mono text-slate-500">01</span>
                </div>

                <div className="space-y-3">
                  {/* НАЗВАНИЕ ТОВАРА */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-1">Product Title</label>
                    <input
                      type="text"
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                      placeholder={isAnalyzing ? "AI is detecting title..." : "e.g. Premium Cold Brew Coffee"}
                      className="w-full bg-[#1F4037] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500/80 transition"
                    />
                  </div>

                  {/* КНОПКА КАТЕГОРИИ И СПИСОК */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-1">Category</label>
                    <button
                      type="button"
                      onClick={() => setIsDropdownOpen((prev) => !prev)}
                      className="w-full bg-[#1F4037] border border-white/10 hover:border-emerald-500/40 px-4 py-3 rounded-xl flex items-center justify-between text-left transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xl leading-none">{selectedCategory.icon}</span>
                        <div>
                          <div className="text-sm font-semibold text-slate-100">{selectedCategory.title}</div>
                          <div className="text-[11px] text-slate-400">({selectedCategory.subtitle})</div>
                        </div>
                      </div>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isDropdownOpen ? "rotate-180" : ""}`} />
                    </button>

                    {/* СПИСОК КАТЕГОРИЙ (РАСКРЫВАЕТСЯ ВНУТРИ ПОТОКА) */}
                    {isDropdownOpen && (
                      <div className="mt-3 grid grid-cols-1 gap-2 p-2 bg-[#1F4037] border border-white/10 rounded-xl max-h-64 overflow-y-auto">
                        {CATEGORIES.map((cat) => {
                          const isSelected = selectedCategory.id === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                changeCategory(cat);
                                setIsDropdownOpen(false);
                              }}
                              className={`flex items-start justify-between p-2.5 rounded-lg text-left transition ${
                                isSelected
                                  ? "bg-emerald-600/20 border border-emerald-500/40 text-white"
                                  : "hover:bg-black/20 text-slate-300"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <span className="text-xl">{cat.icon}</span>
                                <div>
                                  <div className="text-xs font-semibold">{cat.title}</div>
                                  <div className="text-[10px] text-slate-400">({cat.subtitle})</div>
                                </div>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-emerald-400 mt-1" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* ПОДВАРИАНТЫ ВЫБРАННОЙ КАТЕГОРИИ */}
                  <div>
                    <div className="flex items-baseline justify-between mb-1">
                      <label className="text-xs text-slate-400 font-medium">
                        Shot type for {selectedCategory.title}
                      </label>
                      <span className="text-[10px] text-slate-500">
                        {selectedCategory.options.length} options
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2 bg-black/20 border border-white/10 rounded-xl">
                      {selectedCategory.options.map((option) => {
                        const isSelected = selectedOption.id === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setSelectedOptionId(option.id)}
                            title={option.prompt}
                            className={`flex items-start justify-between gap-2 p-2.5 rounded-lg text-left transition ${
                              isSelected
                                ? "bg-emerald-600/20 border border-emerald-500/40 text-white"
                                : "border border-white/10 bg-[#1F4037] hover:bg-black/20 text-slate-300"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-xl shrink-0">{option.icon}</span>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{option.title}</div>
                                <div className="text-[10px] text-slate-400 truncate">({option.subtitle})</div>
                              </div>
                            </div>
                            {isSelected && <Check className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* ADVANCED SETTINGS WITH PROMPT FIELD & AI IDEA BUTTON */}
              <div className="bg-[#1F4037] border border-white/10 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
                    <Sliders className="w-4 h-4 text-emerald-400" /> Advanced Parameters
                  </div>

                  {/* AI IDEA BUTTON */}
                  <button
                    type="button"
                    onClick={handleGenerateIdea}
                    disabled={isSuggestingPrompt}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/25 text-xs font-semibold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    {isSuggestingPrompt ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    AI Idea
                  </button>
                </div>
                {ideaError && (
                  <p className="text-xs text-amber-300/90">{ideaError}</p>
                )}

                <div className="grid grid-cols-2 gap-4">
                  {/* ASPECT RATIO */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Aspect Ratio</label>
                    <div className="flex gap-2">
                      {["1:1", "3:4", "9:16"].map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setAspectRatio(ratio)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition ${
                            aspectRatio === ratio
                              ? "bg-emerald-600/20 border-emerald-500 text-emerald-300"
                              : "bg-[#1F4037] border-white/10 text-slate-400 hover:bg-black/20"
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* STYLE */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Visual Style</label>
                    <div className="flex gap-2">
                      {["Commercial", "Home", "Creative"].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStyle(st.toLowerCase())}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition ${
                            style === st.toLowerCase()
                              ? "bg-emerald-600/20 border-emerald-500 text-emerald-300"
                              : "bg-[#1F4037] border-white/10 text-slate-400 hover:bg-black/20"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* PROMPT DESCRIPTION TEXTAREA */}
                <div>
                  <label className="text-xs text-slate-400 font-medium block mb-1.5">
                    Visual Description & Prompt ({contentType.toUpperCase()})
                  </label>
                  <textarea
                    rows={3}
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder={`Describe how you want your ${contentType} to look, or click 'AI Idea' above...`}
                    className="w-full bg-[#1F4037] border border-white/10 rounded-xl p-3 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/80 transition resize-none"
                  />
                  <p className="text-[10px] text-slate-500 mt-1.5 leading-relaxed">
                    <span className="text-slate-400">
                      {selectedCategory.icon} {selectedOption.title}:
                    </span>{" "}
                    {selectedOption.prompt}
                  </p>
                </div>
              </div>

              {/* GENERATE BUTTON */}
              <button 
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || isUploading || isAnalyzing}
                className={`w-full py-4 rounded-xl font-bold text-white shadow-xl transition flex items-center justify-center gap-2 group cursor-pointer ${
                  isGenerating 
                    ? "bg-emerald-800 opacity-75 cursor-not-allowed" 
                    : "bg-gradient-to-r from-emerald-500 to-green-400 hover:opacity-95 shadow-[0_0_25px_rgba(16,185,129,0.2)]"
                }`}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Generating with AI Magic...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 fill-white" />
                    Generate {contentType.toUpperCase()} · {generationCost} cr
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                  </>
                )}
              </button>
            </div>

            {/* PREVIEW CANVAS (RIGHT - 5 COLS) */}
            <div className="lg:col-span-5 bg-[#121619] border border-white/10 rounded-2xl p-6 min-h-[440px] flex flex-col items-center justify-center text-center relative overflow-hidden">
              {isGenerating ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="relative flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin" />
                    <Sparkles className="w-6 h-6 text-emerald-400 absolute animate-pulse" />
                  </div>
                  <p className="text-sm font-medium text-slate-300">Creating Studio Visuals...</p>
                  <p className="text-xs text-slate-500">
                    {contentType === "video"
                      ? "Kling image-to-video in action — this can take 1–2 minutes"
                      : "Fal.ai FLUX.1 [dev] engine in action"}
                  </p>
                </div>
              ) : generatedImage ? (
                <div className="w-full h-full flex flex-col items-center gap-4">
                  <div className="relative w-full h-80 rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                    {generatedIsVideo ? (
                      <video
                        src={generatedImage}
                        controls
                        playsInline
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : (
                      <img src={generatedImage} alt="Generated Visual" className="w-full h-full object-contain bg-slate-950" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openPublishModal()}
                    className="w-full py-2.5 rounded-lg bg-gradient-to-r from-emerald-500 to-green-400 hover:opacity-95 text-xs font-bold text-white flex items-center justify-center gap-2 transition"
                  >
                    <Send className="w-4 h-4" /> Publish to Social
                  </button>
                  <a 
                    href={generatedImage} 
                    target="_blank" 
                    download={generatedIsVideo ? "flonex-render.mp4" : "flonex-render.png"}
                    className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 border border-slate-700 transition"
                  >
                    <Download className="w-4 h-4" /> Download High-Res Result
                  </a>
                </div>
              ) : (
                <>
                  <div className="w-16 h-16 rounded-full bg-slate-800/80 flex items-center justify-center text-slate-500 mb-4 border border-slate-700/50">
                    <Sparkles className="w-7 h-7" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-300">Ready for Creation</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    Upload a product photo and click generate to see AI-powered visuals and conversion layouts here.
                  </p>
                </>
              )}
            </div>

          </div>

          {/* SAVED GENERATIONS PANEL — always visible */}
          <div className="pt-6 border-t border-slate-800/80">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
                <History className="w-4 h-4 text-emerald-400" /> Saved Generations
              </div>
              <span className="text-xs text-slate-500">{history.length} saved</span>
            </div>

            {historyError && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-rose-300">Не удалось загрузить историю из Supabase</p>
                  <p className="text-[11px] text-rose-200/80 mt-1 break-words">{historyError}</p>
                  <button
                    type="button"
                    onClick={fetchHistory}
                    className="mt-2 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-[11px] font-semibold text-rose-200 transition"
                  >
                    Повторить
                  </button>
                </div>
              </div>
            )}

            {history.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setGeneratedImage(item.result_image_url);
                      setGeneratedIsVideo(isVideoMediaUrl(item.result_image_url));
                    }}
                    className={`group relative h-36 rounded-xl overflow-hidden border bg-slate-900 transition text-left ${
                      generatedImage === item.result_image_url
                        ? "border-emerald-500 ring-2 ring-emerald-500/30"
                        : "border-slate-800 hover:border-emerald-500/50"
                    }`}
                  >
                    {isVideoMediaUrl(item.result_image_url) ? (
                      <video
                        src={item.result_image_url}
                        muted
                        playsInline
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <img
                        src={item.result_image_url}
                        alt={item.product_name || "Generation"}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 to-transparent p-2 opacity-0 group-hover:opacity-100 transition">
                      <p className="text-[10px] text-slate-300 truncate">
                        {item.product_name || "Untitled"}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/10 bg-[#1F4037] p-8 text-center">
                <History className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-slate-400">No saved images yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Generate a photo — it will appear here and stay after refresh
                </p>
              </div>
            )}
          </div>

        </div>
      </main>

      {isPublishOpen && (
        <PublishModal
          onClose={() => {
            setIsPublishOpen(false);
            setPublishTarget(null);
          }}
          initialMedia={publishMedia}
          lockedPlatform={publishTarget}
          productName={productName}
        />
      )}
    </div>
  );
}