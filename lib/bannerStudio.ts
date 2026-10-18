export type BannerPresetId = "square" | "story" | "marketplace";

export interface BannerPreset {
  id: BannerPresetId;
  label: string;
  ratio: string;
  width: number;
  height: number;
  usage: string;
}

export const BANNER_PRESETS: readonly BannerPreset[] = [
  { id: "square", label: "Square", ratio: "1:1", width: 1080, height: 1080, usage: "Feed posts, product cards" },
  { id: "story", label: "Story", ratio: "9:16", width: 1080, height: 1920, usage: "Stories, Reels, TikTok" },
  {
    id: "marketplace",
    label: "Marketplace banner",
    ratio: "8:3",
    width: 1600,
    height: 600,
    usage: "Store hero, Amazon, Etsy",
  },
];

export function findPreset(id: BannerPresetId): BannerPreset {
  return BANNER_PRESETS.find((preset) => preset.id === id) ?? BANNER_PRESETS[0];
}

export type BannerFontId = "geist" | "montserrat" | "bebas" | "playfair";

export const BANNER_FONTS: readonly { id: BannerFontId; label: string }[] = [
  { id: "geist", label: "Geist" },
  { id: "montserrat", label: "Montserrat" },
  { id: "bebas", label: "Bebas Neue" },
  { id: "playfair", label: "Playfair" },
];

export type BadgeShape = "pill" | "tag" | "circle";

export const BADGE_SHAPES: readonly { id: BadgeShape; label: string }[] = [
  { id: "pill", label: "Pill" },
  { id: "tag", label: "Tag" },
  { id: "circle", label: "Circle" },
];

export type TextWeight = 400 | 600 | 800;

export const TEXT_WEIGHTS: readonly { id: TextWeight; label: string }[] = [
  { id: 400, label: "Regular" },
  { id: 600, label: "Semibold" },
  { id: 800, label: "Black" },
];

export type CurrencyCode = "USD" | "EUR" | "GBP" | "TRY" | "AZN";

export const CURRENCIES: readonly CurrencyCode[] = ["USD", "EUR", "GBP", "TRY", "AZN"];

/** Размер слоя в процентах от короткой стороны баннера — так слои масштабируются между пресетами. */
export const ELEMENT_SIZE = { min: 2, max: 24 } as const;

export const IMAGE_DIM_MAX = 0.7;

interface ElementBase {
  id: string;
  /** Центр слоя в долях ширины/высоты баннера (0–1). */
  x: number;
  y: number;
  size: number;
  fontId: BannerFontId;
  color: string;
}

export interface TextElement extends ElementBase {
  kind: "text";
  text: string;
  weight: TextWeight;
}

export interface BadgeElement extends ElementBase {
  kind: "badge";
  text: string;
  background: string;
  shape: BadgeShape;
}

export interface PriceElement extends ElementBase {
  kind: "price";
  price: number;
  oldPrice: number | null;
  currency: CurrencyCode;
  background: string;
}

export type BannerElement = TextElement | BadgeElement | PriceElement;

export type ImageFit = "cover" | "contain";

export interface BannerDocument {
  presetId: BannerPresetId;
  background: string;
  imageFit: ImageFit;
  /** Затемнение фото под текстом, 0–IMAGE_DIM_MAX. */
  imageDim: number;
  elements: BannerElement[];
}

export interface BadgeTemplate {
  id: string;
  text: string;
  background: string;
  color: string;
  shape: BadgeShape;
}

export const BADGE_LIBRARY: readonly BadgeTemplate[] = [
  { id: "discount-20", text: "-20% OFF", background: "#e11d48", color: "#ffffff", shape: "pill" },
  { id: "best-seller", text: "Best Seller", background: "#f59e0b", color: "#1c1917", shape: "tag" },
  { id: "free-shipping", text: "Free Shipping", background: "#10b981", color: "#ffffff", shape: "pill" },
  { id: "new", text: "NEW", background: "#7c3aed", color: "#ffffff", shape: "circle" },
  { id: "limited", text: "Limited Edition", background: "#0f172a", color: "#f8fafc", shape: "tag" },
  { id: "sale", text: "SALE", background: "#ef4444", color: "#ffffff", shape: "circle" },
  { id: "top-rated", text: "Top Rated ★", background: "#2563eb", color: "#ffffff", shape: "tag" },
  { id: "eco", text: "Eco Friendly", background: "#16a34a", color: "#ffffff", shape: "pill" },
];

export const BADGE_DRAG_TYPE = "application/x-flonex-badge";

export const BACKGROUND_SWATCHES = ["#0b0f19", "#111827", "#ffffff", "#f5f5f4", "#fef3c7", "#ede9fe", "#7c3aed", "#e11d48"];

export const COLOR_SWATCHES = ["#ffffff", "#0f172a", "#e11d48", "#f59e0b", "#10b981", "#2563eb", "#7c3aed", "#ec4899"];

export function createElementId(): string {
  return crypto.randomUUID();
}

export function createBadge(template: BadgeTemplate, x: number, y: number): BadgeElement {
  return {
    id: createElementId(),
    kind: "badge",
    x,
    y,
    size: 5,
    fontId: "montserrat",
    text: template.text,
    color: template.color,
    background: template.background,
    shape: template.shape,
  };
}

export function createText(x: number, y: number): TextElement {
  return {
    id: createElementId(),
    kind: "text",
    x,
    y,
    size: 6,
    fontId: "geist",
    text: "Your headline",
    color: "#ffffff",
    weight: 800,
  };
}

export function createPriceTag(x: number, y: number): PriceElement {
  return {
    id: createElementId(),
    kind: "price",
    x,
    y,
    size: 8,
    fontId: "montserrat",
    price: 39.99,
    oldPrice: 49.99,
    currency: "USD",
    color: "#ffffff",
    background: "#e11d48",
  };
}

/** Скидка в целых процентах, если старая цена больше новой. */
export function discountPercent(price: number, oldPrice: number | null): number | null {
  if (!oldPrice || price <= 0 || oldPrice <= price) return null;
  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

export function formatPrice(value: number, currency: CurrencyCode): string {
  const whole = Number.isInteger(value);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export const INITIAL_BANNER: BannerDocument = {
  presetId: "square",
  background: "#0b0f19",
  imageFit: "cover",
  imageDim: 0.25,
  elements: [
    {
      id: "headline",
      kind: "text",
      x: 0.5,
      y: 0.13,
      size: 8,
      fontId: "bebas",
      text: "Summer Collection",
      color: "#ffffff",
      weight: 400,
    },
    {
      id: "subheadline",
      kind: "text",
      x: 0.5,
      y: 0.22,
      size: 3.4,
      fontId: "geist",
      text: "Fresh styles for the season",
      color: "#e2e8f0",
      weight: 400,
    },
    {
      id: "badge-discount",
      kind: "badge",
      x: 0.8,
      y: 0.34,
      size: 5,
      fontId: "montserrat",
      text: "-20% OFF",
      color: "#ffffff",
      background: "#e11d48",
      shape: "pill",
    },
    {
      id: "price",
      kind: "price",
      x: 0.2,
      y: 0.86,
      size: 7,
      fontId: "montserrat",
      price: 39.99,
      oldPrice: 49.99,
      currency: "USD",
      color: "#ffffff",
      background: "#7c3aed",
    },
  ],
};
