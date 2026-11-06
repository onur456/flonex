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

export type BannerFontId =
  | "geist"
  | "montserrat"
  | "poppins"
  | "bebas"
  | "anton"
  | "oswald"
  | "playfair"
  | "pacifico"
  | "caveat";

export const BANNER_FONTS: readonly { id: BannerFontId; label: string }[] = [
  { id: "geist", label: "Geist" },
  { id: "montserrat", label: "Montserrat" },
  { id: "poppins", label: "Poppins" },
  { id: "bebas", label: "Bebas Neue" },
  { id: "anton", label: "Anton" },
  { id: "oswald", label: "Oswald" },
  { id: "playfair", label: "Playfair" },
  { id: "pacifico", label: "Pacifico" },
  { id: "caveat", label: "Caveat" },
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
/** Ширина фигуры в процентах от короткой стороны; у баннера 8:3 полная ширина ≈ 267%. */
export const SHAPE_SIZE = { min: 1, max: 300 } as const;

export const IMAGE_DIM_MAX = 0.7;

interface ElementBase {
  id: string;
  /** Центр слоя в долях ширины/высоты баннера (0–1). */
  x: number;
  y: number;
  size: number;
  color: string;
  /** 0–1, по умолчанию 1. */
  opacity?: number;
}

interface TypedElementBase extends ElementBase {
  fontId: BannerFontId;
}

export interface TextElement extends TypedElementBase {
  kind: "text";
  text: string;
  weight: TextWeight;
  shadow?: boolean;
}

export interface BadgeElement extends TypedElementBase {
  kind: "badge";
  text: string;
  background: string;
  shape: BadgeShape;
}

export interface PriceElement extends TypedElementBase {
  kind: "price";
  price: number;
  oldPrice: number | null;
  currency: CurrencyCode;
  background: string;
}

export type ShapeFigure =
  | "rect"
  | "rounded"
  | "circle"
  | "triangle"
  | "star"
  | "burst"
  | "sparkle"
  | "heart"
  | "arrow"
  | "bubble"
  | "line";

/** Фигура: `size` — ширина, высота = size × aspect, `color` — заливка. */
export interface ShapeElement extends ElementBase {
  kind: "shape";
  figure: ShapeFigure;
  aspect: number;
}

export type BannerElement = TextElement | BadgeElement | PriceElement | ShapeElement;

export function elementSizeRange(element: BannerElement): { min: number; max: number } {
  return element.kind === "shape" ? SHAPE_SIZE : ELEMENT_SIZE;
}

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
  { id: "new", text: "NEW", background: "#10b981", color: "#ffffff", shape: "circle" },
  { id: "limited", text: "Limited Edition", background: "#0f172a", color: "#f8fafc", shape: "tag" },
  { id: "sale", text: "SALE", background: "#ef4444", color: "#ffffff", shape: "circle" },
  { id: "top-rated", text: "Top Rated ★", background: "#2563eb", color: "#ffffff", shape: "tag" },
  { id: "eco", text: "Eco Friendly", background: "#16a34a", color: "#ffffff", shape: "pill" },
];

export interface ShapeTemplate {
  id: string;
  label: string;
  group: "shapes" | "lines";
  figure: ShapeFigure;
  aspect: number;
  size: number;
}

export const SHAPE_LIBRARY: readonly ShapeTemplate[] = [
  { id: "rect", label: "Square", group: "shapes", figure: "rect", aspect: 1, size: 30 },
  { id: "rounded", label: "Rounded square", group: "shapes", figure: "rounded", aspect: 1, size: 30 },
  { id: "circle", label: "Circle", group: "shapes", figure: "circle", aspect: 1, size: 30 },
  { id: "triangle", label: "Triangle", group: "shapes", figure: "triangle", aspect: 0.87, size: 30 },
  { id: "star", label: "Star", group: "shapes", figure: "star", aspect: 0.95, size: 26 },
  { id: "burst", label: "Starburst", group: "shapes", figure: "burst", aspect: 1, size: 28 },
  { id: "sparkle", label: "Sparkle", group: "shapes", figure: "sparkle", aspect: 1, size: 14 },
  { id: "heart", label: "Heart", group: "shapes", figure: "heart", aspect: 0.9, size: 22 },
  { id: "arrow", label: "Arrow", group: "shapes", figure: "arrow", aspect: 0.6, size: 24 },
  { id: "bubble", label: "Speech bubble", group: "shapes", figure: "bubble", aspect: 0.8, size: 32 },
  { id: "banner", label: "Banner strip", group: "shapes", figure: "rect", aspect: 0.18, size: 80 },
  { id: "line", label: "Line", group: "lines", figure: "line", aspect: 0.012, size: 40 },
  { id: "bar", label: "Thick bar", group: "lines", figure: "line", aspect: 0.06, size: 40 },
  { id: "divider", label: "Short divider", group: "lines", figure: "line", aspect: 0.05, size: 12 },
];

export interface TextPart {
  fontId: BannerFontId;
  weight: TextWeight;
  size: number;
  /** Смещение по Y от точки вставки, в долях высоты баннера. */
  dy: number;
  text: string;
  color?: string;
}

export interface TextPreset extends TextPart {
  id: string;
  label: string;
}

export const TEXT_PRESETS: readonly TextPreset[] = [
  { id: "heading", label: "Add a heading", fontId: "montserrat", weight: 800, size: 9, dy: 0, text: "Add a heading" },
  { id: "subheading", label: "Add a subheading", fontId: "montserrat", weight: 600, size: 5, dy: 0, text: "Add a subheading" },
  { id: "body", label: "Add a little bit of body text", fontId: "geist", weight: 400, size: 3.2, dy: 0, text: "Add a little bit of body text" },
];

export interface FontCombo {
  id: string;
  label: string;
  parts: readonly TextPart[];
}

export const FONT_COMBOS: readonly FontCombo[] = [
  {
    id: "big-sale",
    label: "Big sale",
    parts: [
      { fontId: "anton", weight: 400, size: 14, dy: -0.04, text: "BIG SALE" },
      { fontId: "montserrat", weight: 600, size: 3.6, dy: 0.06, text: "Up to 50% off everything" },
    ],
  },
  {
    id: "new-arrivals",
    label: "New arrivals",
    parts: [
      { fontId: "playfair", weight: 600, size: 9, dy: -0.03, text: "New Arrivals" },
      { fontId: "geist", weight: 600, size: 2.8, dy: 0.05, text: "SPRING · SUMMER 2026" },
    ],
  },
  {
    id: "flash-deal",
    label: "Flash deal",
    parts: [
      { fontId: "pacifico", weight: 400, size: 9, dy: -0.035, text: "Flash deal" },
      { fontId: "oswald", weight: 600, size: 4.4, dy: 0.06, text: "TODAY ONLY" },
    ],
  },
  {
    id: "black-friday",
    label: "Black Friday",
    parts: [
      { fontId: "bebas", weight: 400, size: 13, dy: -0.035, text: "BLACK FRIDAY" },
      { fontId: "poppins", weight: 400, size: 3.2, dy: 0.05, text: "Biggest discounts of the year" },
    ],
  },
  {
    id: "handmade",
    label: "Handmade",
    parts: [
      { fontId: "caveat", weight: 600, size: 10, dy: -0.035, text: "handmade with love" },
      { fontId: "poppins", weight: 600, size: 2.6, dy: 0.05, text: "SMALL BATCH · ECO MATERIALS" },
    ],
  },
  {
    id: "limited-drop",
    label: "Limited drop",
    parts: [
      { fontId: "oswald", weight: 600, size: 10, dy: -0.035, text: "LIMITED DROP" },
      { fontId: "geist", weight: 400, size: 3.2, dy: 0.05, text: "Only 100 pieces available" },
    ],
  },
];

export type LibraryItemKind = "badge" | "shape" | "text" | "combo";

export interface LibraryItemRef {
  kind: LibraryItemKind;
  id: string;
}

export const LIBRARY_DRAG_TYPE = "application/x-flonex-element";

export function encodeLibraryItem(ref: LibraryItemRef): string {
  return `${ref.kind}:${ref.id}`;
}

export function decodeLibraryItem(raw: string): LibraryItemRef | null {
  const [kind, id] = raw.split(":");
  if (!id || !["badge", "shape", "text", "combo"].includes(kind)) return null;
  return { kind: kind as LibraryItemKind, id };
}

export const BACKGROUND_SWATCHES = ["#0A0C0E", "#121619", "#ffffff", "#f5f5f4", "#fef3c7", "#d1fae5", "#10b981", "#e11d48"];

export const COLOR_SWATCHES = ["#ffffff", "#0f172a", "#e11d48", "#f59e0b", "#10b981", "#2563eb", "#059669", "#d4d4d8"];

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

export function createShape(template: ShapeTemplate, x: number, y: number): ShapeElement {
  return {
    id: createElementId(),
    kind: "shape",
    x,
    y,
    size: template.size,
    aspect: template.aspect,
    figure: template.figure,
    color: "#10b981",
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

export function createTextFromPreset(preset: TextPart, x: number, y: number): TextElement {
  return {
    id: createElementId(),
    kind: "text",
    x,
    y: clamp01(y + preset.dy),
    size: preset.size,
    fontId: preset.fontId,
    text: preset.text,
    color: preset.color ?? "#ffffff",
    weight: preset.weight,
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

/** Слои для элемента библиотеки; комбинация шрифтов даёт несколько слоёв. */
export function createLibraryElements(ref: LibraryItemRef, x: number, y: number): BannerElement[] {
  switch (ref.kind) {
    case "badge": {
      const template = BADGE_LIBRARY.find((badge) => badge.id === ref.id);
      return template ? [createBadge(template, x, y)] : [];
    }
    case "shape": {
      const template = SHAPE_LIBRARY.find((shape) => shape.id === ref.id);
      return template ? [createShape(template, x, y)] : [];
    }
    case "text": {
      const preset = TEXT_PRESETS.find((text) => text.id === ref.id);
      return preset ? [createTextFromPreset(preset, x, y)] : [];
    }
    case "combo": {
      const combo = FONT_COMBOS.find((item) => item.id === ref.id);
      return combo ? combo.parts.map((part) => createTextFromPreset(part, x, y)) : [];
    }
  }
}

/** Копия слоёв с новыми id — для шаблонов и дублирования. */
export function cloneElements(elements: readonly BannerElement[]): BannerElement[] {
  return elements.map((element) => ({ ...element, id: createElementId() }));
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
  background: "#0A0C0E",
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
      background: "#10b981",
    },
  ],
};
