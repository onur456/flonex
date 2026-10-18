import {
  cloneElements,
  type BadgeElement,
  type BadgeShape,
  type BannerDocument,
  type BannerElement,
  type BannerFontId,
  type BannerPresetId,
  type PriceElement,
  type ShapeElement,
  type ShapeFigure,
  type TextElement,
  type TextWeight,
} from "./bannerStudio";

export interface BannerTemplate {
  id: string;
  name: string;
  doc: BannerDocument;
}

function text(
  x: number,
  y: number,
  size: number,
  fontId: BannerFontId,
  weight: TextWeight,
  content: string,
  color = "#ffffff",
  shadow = false
): TextElement {
  return { id: "", kind: "text", x, y, size, fontId, weight, text: content, color, shadow };
}

function shape(
  x: number,
  y: number,
  size: number,
  aspect: number,
  figure: ShapeFigure,
  color: string,
  opacity = 1
): ShapeElement {
  return { id: "", kind: "shape", x, y, size, aspect, figure, color, opacity };
}

function badge(
  x: number,
  y: number,
  size: number,
  content: string,
  background: string,
  color: string,
  badgeShape: BadgeShape
): BadgeElement {
  return { id: "", kind: "badge", x, y, size, fontId: "montserrat", text: content, background, color, shape: badgeShape };
}

function price(
  x: number,
  y: number,
  size: number,
  value: number,
  oldPrice: number | null,
  background: string,
  color = "#ffffff"
): PriceElement {
  return { id: "", kind: "price", x, y, size, fontId: "montserrat", price: value, oldPrice, currency: "USD", background, color };
}

function template(
  id: string,
  name: string,
  presetId: BannerPresetId,
  background: string,
  imageDim: number,
  elements: BannerElement[]
): BannerTemplate {
  return { id, name, doc: { presetId, background, imageFit: "cover", imageDim, elements } };
}

export const BANNER_TEMPLATES: readonly BannerTemplate[] = [
  template("mega-sale", "Mega sale", "square", "#e11d48", 0.35, [
    shape(0.88, 0.1, 60, 1, "circle", "#fb7185", 0.55),
    shape(0.06, 0.96, 45, 1, "circle", "#9f1239", 0.6),
    shape(0.16, 0.18, 8, 1, "sparkle", "#fde68a"),
    shape(0.86, 0.6, 5, 1, "sparkle", "#ffffff"),
    text(0.5, 0.33, 24, "anton", 400, "MEGA"),
    text(0.5, 0.55, 24, "anton", 400, "SALE", "#fde68a"),
    text(0.5, 0.72, 3.4, "montserrat", 600, "Up to 70% off · This week only"),
    price(0.24, 0.87, 6, 29.99, 99.99, "#0f172a"),
    shape(0.8, 0.86, 26, 1, "burst", "#fde68a"),
    text(0.8, 0.86, 7, "anton", 400, "-70%", "#e11d48"),
  ]),
  template("new-arrivals", "New arrivals", "square", "#f5f5f4", 0, [
    text(0.5, 0.12, 9.5, "playfair", 600, "New Arrivals", "#1c1917"),
    shape(0.5, 0.2, 14, 0.012, "line", "#1c1917"),
    text(0.5, 0.25, 2.6, "geist", 600, "SPRING · SUMMER 2026", "#57534e"),
    badge(0.86, 0.42, 5, "NEW", "#b45309", "#ffffff", "circle"),
    price(0.5, 0.86, 7, 59, null, "#1c1917", "#fafaf9"),
  ]),
  template("spotlight", "Product spotlight", "square", "#0b0f19", 0.15, [
    shape(0.5, 0.9, 100, 0.2, "rect", "#7c3aed", 0.92),
    text(0.5, 0.865, 5, "montserrat", 800, "Wireless Headphones"),
    text(0.5, 0.935, 2.6, "geist", 400, "Free shipping · 2-year warranty", "#ede9fe"),
    badge(0.16, 0.07, 4, "Best Seller", "#f59e0b", "#1c1917", "tag"),
    price(0.85, 0.1, 6, 129, 159, "#e11d48"),
  ]),
  template("handmade", "Handmade", "square", "#ede9fe", 0.2, [
    shape(0.5, 0.42, 44, 0.9, "heart", "#f472b6", 0.35),
    text(0.5, 0.4, 11, "caveat", 600, "handmade with love", "#4c1d95"),
    text(0.5, 0.52, 2.6, "poppins", 600, "SMALL BATCH · ECO MATERIALS", "#6d28d9"),
    badge(0.5, 0.62, 4, "Eco Friendly", "#16a34a", "#ffffff", "pill"),
    price(0.5, 0.84, 7, 24, null, "#4c1d95"),
  ]),
  template("flash-story", "Flash sale story", "story", "#7c3aed", 0.3, [
    shape(0.95, 0.05, 70, 1, "circle", "#a78bfa", 0.45),
    shape(0.05, 0.62, 50, 1, "circle", "#4c1d95", 0.5),
    shape(0.18, 0.2, 9, 1, "sparkle", "#fde68a"),
    shape(0.84, 0.3, 6, 1, "sparkle", "#ffffff"),
    text(0.5, 0.11, 22, "anton", 400, "FLASH"),
    text(0.5, 0.245, 22, "anton", 400, "SALE", "#fde68a"),
    badge(0.5, 0.35, 5.5, "-40% OFF", "#e11d48", "#ffffff", "pill"),
    shape(0.5, 0.88, 76, 0.2, "rounded", "#ffffff"),
    text(0.5, 0.88, 5, "montserrat", 800, "SHOP NOW", "#7c3aed"),
    text(0.5, 0.95, 2.6, "geist", 400, "Ends Sunday · While stocks last", "#ede9fe"),
  ]),
  template("drop-story", "Product drop story", "story", "#111827", 0.35, [
    text(0.5, 0.09, 9, "pacifico", 400, "Just dropped", "#ffffff", true),
    text(0.5, 0.16, 7, "playfair", 600, "The Everyday Tote", "#ffffff", true),
    shape(0.5, 0.205, 12, 0.012, "line", "#f59e0b"),
    badge(0.5, 0.25, 3.6, "Limited Edition", "#f59e0b", "#1c1917", "tag"),
    price(0.5, 0.8, 8, 89, 119, "#f59e0b", "#1c1917"),
    text(0.5, 0.92, 3, "geist", 600, "TAP TO SHOP", "#cbd5e1", true),
  ]),
  template("hero-split", "Hero split", "marketplace", "#0b0f19", 0, [
    shape(0.2, 0.5, 107, 0.94, "rect", "#7c3aed"),
    shape(0.36, 0.15, 8, 1, "sparkle", "#fde68a"),
    text(0.2, 0.33, 16, "bebas", 400, "Summer Deals"),
    text(0.2, 0.52, 4.6, "geist", 600, "Up to 50% off bestsellers", "#ede9fe"),
    badge(0.2, 0.72, 5, "Free Shipping", "#10b981", "#ffffff", "pill"),
    price(0.9, 0.78, 9, 49, 69, "#e11d48"),
  ]),
  template("weekend-promo", "Weekend promo", "marketplace", "#fef3c7", 0, [
    shape(0.04, 0.1, 30, 1, "circle", "#fcd34d", 0.7),
    text(0.36, 0.38, 13, "playfair", 600, "Weekend Special", "#1c1917"),
    text(0.36, 0.6, 4.4, "montserrat", 600, "Selected items · Ends Sunday", "#78350f"),
    shape(0.36, 0.72, 30, 0.02, "line", "#e11d48"),
    shape(0.86, 0.5, 76, 1, "burst", "#e11d48"),
    text(0.86, 0.5, 20, "anton", 400, "-30%"),
  ]),
];

/** Документ из шаблона с новыми id слоёв; фото и его режим заполнения остаются от текущего баннера. */
export function applyTemplate(current: BannerDocument, item: BannerTemplate): BannerDocument {
  return {
    ...item.doc,
    imageFit: current.imageFit,
    elements: cloneElements(item.doc.elements),
  };
}
