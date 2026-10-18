import {
  BANNER_FONTS,
  findPreset,
  formatPrice,
  type BadgeElement,
  type BannerDocument,
  type BannerElement,
  type BannerFontId,
  type PriceElement,
  type TextElement,
} from "./bannerStudio";

export type FontFamilyMap = Record<BannerFontId, string>;

/** Габариты слоя в координатах баннера (px пресета). */
export interface ElementBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RenderOptions {
  image: HTMLImageElement | null;
  fontFamily: FontFamilyMap;
  selectedId?: string | null;
  /** Сколько px баннера приходится на один экранный px — для толщины рамки выделения. */
  pixelSize?: number;
}

interface Frame {
  width: number;
  height: number;
  unit: number;
  family: string;
}

const LINE_HEIGHT = 1.15;

function drawImage(ctx: CanvasRenderingContext2D, image: HTMLImageElement, doc: BannerDocument, w: number, h: number) {
  const iw = image.naturalWidth;
  const ih = image.naturalHeight;
  if (!iw || !ih) return;
  const scale = doc.imageFit === "cover" ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(image, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function drawText(ctx: CanvasRenderingContext2D, el: TextElement, frame: Frame): ElementBox {
  const fontSize = el.size * frame.unit;
  const lineHeight = fontSize * LINE_HEIGHT;
  const lines = el.text.split("\n");
  ctx.font = `${el.weight} ${fontSize}px ${frame.family}`;
  const width = Math.max(fontSize, ...lines.map((line) => ctx.measureText(line).width));
  const height = lines.length * lineHeight;
  const cx = el.x * frame.width;
  const top = el.y * frame.height - height / 2;

  ctx.fillStyle = el.color;
  lines.forEach((line, index) => ctx.fillText(line, cx, top + lineHeight * (index + 0.5)));
  return { id: el.id, x: cx - width / 2, y: top, width, height };
}

function drawBadge(ctx: CanvasRenderingContext2D, el: BadgeElement, frame: Frame): ElementBox {
  const fontSize = el.size * frame.unit;
  ctx.font = `700 ${fontSize}px ${frame.family}`;
  const textWidth = Math.max(fontSize, ctx.measureText(el.text).width);

  let width = textWidth + fontSize * 1.4;
  let height = fontSize * 1.9;
  if (el.shape === "circle") {
    width = Math.max(width, height) * 1.05;
    height = width;
  }
  const x = el.x * frame.width - width / 2;
  const y = el.y * frame.height - height / 2;
  const radius = el.shape === "tag" ? height * 0.18 : height / 2;

  ctx.fillStyle = el.background;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();

  ctx.fillStyle = el.color;
  ctx.fillText(el.text, x + width / 2, y + height / 2);
  return { id: el.id, x, y, width, height };
}

function drawPrice(ctx: CanvasRenderingContext2D, el: PriceElement, frame: Frame): ElementBox {
  const fontSize = el.size * frame.unit;
  const oldSize = fontSize * 0.45;
  const priceLabel = formatPrice(el.price, el.currency);
  const oldLabel = el.oldPrice ? formatPrice(el.oldPrice, el.currency) : null;

  ctx.font = `800 ${fontSize}px ${frame.family}`;
  const priceWidth = ctx.measureText(priceLabel).width;
  ctx.font = `500 ${oldSize}px ${frame.family}`;
  const oldWidth = oldLabel ? ctx.measureText(oldLabel).width : 0;

  const padX = fontSize * 0.45;
  const padY = fontSize * 0.28;
  const oldBlock = oldLabel ? oldSize * 1.25 : 0;
  const width = Math.max(priceWidth, oldWidth) + padX * 2;
  const height = fontSize + oldBlock + padY * 2;
  const x = el.x * frame.width - width / 2;
  const y = el.y * frame.height - height / 2;
  const cx = x + width / 2;

  ctx.fillStyle = el.background;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, fontSize * 0.25);
  ctx.fill();

  ctx.fillStyle = el.color;
  if (oldLabel) {
    const oldY = y + padY + oldBlock / 2;
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillText(oldLabel, cx, oldY);
    ctx.fillRect(cx - oldWidth / 2, oldY - oldSize * 0.06, oldWidth, Math.max(1, oldSize * 0.09));
    ctx.restore();
  }
  ctx.font = `800 ${fontSize}px ${frame.family}`;
  ctx.fillText(priceLabel, cx, y + padY + oldBlock + fontSize / 2);
  return { id: el.id, x, y, width, height };
}

function drawElement(ctx: CanvasRenderingContext2D, el: BannerElement, frame: Frame): ElementBox {
  switch (el.kind) {
    case "text":
      return drawText(ctx, el, frame);
    case "badge":
      return drawBadge(ctx, el, frame);
    case "price":
      return drawPrice(ctx, el, frame);
  }
}

function drawSelection(ctx: CanvasRenderingContext2D, box: ElementBox, pixelSize: number) {
  const pad = 6 * pixelSize;
  const handle = 7 * pixelSize;
  const x = box.x - pad;
  const y = box.y - pad;
  const w = box.width + pad * 2;
  const h = box.height + pad * 2;

  ctx.save();
  ctx.strokeStyle = "#a78bfa";
  ctx.lineWidth = 1.5 * pixelSize;
  ctx.setLineDash([5 * pixelSize, 4 * pixelSize]);
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
  ctx.fillStyle = "#ffffff";
  for (const [hx, hy] of [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h],
  ]) {
    ctx.fillRect(hx - handle / 2, hy - handle / 2, handle, handle);
    ctx.strokeRect(hx - handle / 2, hy - handle / 2, handle, handle);
  }
  ctx.restore();
}

/** Рисует баннер в координатах пресета; трансформацию под экран задаёт вызывающий код. */
export function renderBanner(ctx: CanvasRenderingContext2D, doc: BannerDocument, options: RenderOptions): ElementBox[] {
  const { width, height } = findPreset(doc.presetId);
  const unit = Math.min(width, height) / 100;

  ctx.save();
  ctx.fillStyle = doc.background;
  ctx.fillRect(0, 0, width, height);
  if (options.image) {
    drawImage(ctx, options.image, doc, width, height);
    if (doc.imageDim > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${doc.imageDim})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const boxes = doc.elements.map((el) =>
    drawElement(ctx, el, { width, height, unit, family: options.fontFamily[el.fontId] })
  );
  ctx.restore();

  const selected = options.selectedId ? boxes.find((box) => box.id === options.selectedId) : undefined;
  if (selected) drawSelection(ctx, selected, options.pixelSize ?? 1);
  return boxes;
}

/** Верхний слой под точкой (координаты баннера). */
export function hitTest(boxes: ElementBox[], x: number, y: number, tolerance = 0): ElementBox | null {
  for (let i = boxes.length - 1; i >= 0; i--) {
    const box = boxes[i];
    if (
      x >= box.x - tolerance &&
      x <= box.x + box.width + tolerance &&
      y >= box.y - tolerance &&
      y <= box.y + box.height + tolerance
    ) {
      return box;
    }
  }
  return null;
}

export async function loadBannerFonts(fontFamily: FontFamilyMap): Promise<void> {
  await Promise.all(
    BANNER_FONTS.flatMap(({ id }) =>
      [400, 500, 600, 700, 800].map((weight) => document.fonts.load(`${weight} 32px ${fontFamily[id]}`))
    )
  );
}

export type BannerExportFormat = "png" | "jpeg";

export async function exportBanner(
  doc: BannerDocument,
  options: Omit<RenderOptions, "selectedId" | "pixelSize">,
  format: BannerExportFormat
): Promise<Blob> {
  const { width, height } = findPreset(doc.presetId);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported in this browser");

  await loadBannerFonts(options.fontFamily);
  renderBanner(ctx, doc, options);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Export failed"))),
      `image/${format}`,
      0.92
    );
  });
}
