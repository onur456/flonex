"use client";

import type { ReactNode } from "react";
import {
  ArrowLeft,
  BadgePercent,
  BringToFront,
  Copy,
  MousePointerClick,
  SendToBack,
  Tag,
  Trash2,
  Type,
} from "lucide-react";
import {
  BACKGROUND_SWATCHES,
  BADGE_SHAPES,
  BANNER_FONTS,
  COLOR_SWATCHES,
  CURRENCIES,
  IMAGE_DIM_MAX,
  SHAPE_SIZE,
  TEXT_WEIGHTS,
  discountPercent,
  elementSizeRange,
  formatPrice,
  type BadgeElement,
  type BannerDocument,
  type BannerElement,
  type CurrencyCode,
  type ImageFit,
  type PriceElement,
  type ShapeElement,
  type TextElement,
} from "@/lib/bannerStudio";
import { BANNER_FONT_FAMILY } from "./fonts";

type EditableFields<T> = Omit<T, "id" | "kind">;
export type ElementPatch = Partial<
  EditableFields<TextElement> &
    EditableFields<BadgeElement> &
    EditableFields<PriceElement> &
    EditableFields<ShapeElement>
>;
export type DocumentPatch = Partial<Omit<BannerDocument, "elements" | "presetId">>;

interface InspectorPanelProps {
  doc: BannerDocument;
  selected: BannerElement | null;
  hasImage: boolean;
  onDocChange: (patch: DocumentPatch) => void;
  onElementChange: (patch: ElementPatch) => void;
  onDeselect: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onAddText: () => void;
  onAddPrice: () => void;
  onAddDiscountBadge: (percent: number) => void;
}

const inputClass =
  "w-full rounded-xl border border-violet-900/30 bg-slate-950/60 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-violet-500/50";

const ELEMENT_TITLES: Record<BannerElement["kind"], string> = {
  text: "Text layer",
  badge: "Badge",
  price: "Price tag",
  shape: "Shape",
};

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        {hint && <span className="text-[11px] tabular-nums text-slate-500">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-violet-900/30 bg-slate-950/40 p-1">
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
              active ? "bg-violet-600/40 text-white" : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function ColorPicker({
  value,
  swatches,
  onChange,
  label,
}: {
  value: string;
  swatches: readonly string[];
  onChange: (color: string) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {swatches.map((color) => {
        const active = color.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={color}
            type="button"
            aria-label={`${label} ${color}`}
            aria-pressed={active}
            onClick={() => onChange(color)}
            style={{ backgroundColor: color }}
            className={`h-6 w-6 rounded-full border transition ${
              active ? "border-white ring-2 ring-violet-500/60" : "border-white/15 hover:scale-110"
            }`}
          />
        );
      })}
      <label
        className="relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border border-dashed border-slate-500 bg-[conic-gradient(#f43f5e,#f59e0b,#10b981,#3b82f6,#a855f7,#f43f5e)]"
        title="Custom color"
      >
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={`Custom ${label.toLowerCase()}`}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

function SecondaryButton({ onClick, children, danger }: { onClick: () => void; children: ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-medium transition ${
        danger
          ? "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
          : "border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

function parsePrice(raw: string): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function PriceGenerator({
  element,
  onChange,
  onAddDiscountBadge,
}: {
  element: PriceElement;
  onChange: (patch: ElementPatch) => void;
  onAddDiscountBadge: (percent: number) => void;
}) {
  const discount = discountPercent(element.price, element.oldPrice);
  return (
    <div className="space-y-3 rounded-xl border border-violet-900/30 bg-slate-950/40 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-200">Price tag generator</span>
        <select
          value={element.currency}
          onChange={(event) => onChange({ currency: event.target.value as CurrencyCode })}
          aria-label="Currency"
          className="rounded-lg border border-violet-900/30 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-violet-500/50"
        >
          {CURRENCIES.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-slate-500">Price</span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={element.price || ""}
            onChange={(event) => onChange({ price: parsePrice(event.target.value) })}
            className={inputClass}
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-slate-500">Old price</span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={element.oldPrice ?? ""}
            placeholder="Optional"
            onChange={(event) => onChange({ oldPrice: parsePrice(event.target.value) || null })}
            className={inputClass}
          />
        </label>
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-400">
          {formatPrice(element.price, element.currency)}
          {element.oldPrice ? (
            <span className="ml-1.5 text-slate-600 line-through">{formatPrice(element.oldPrice, element.currency)}</span>
          ) : null}
        </span>
        {discount !== null && <span className="font-semibold text-emerald-400">−{discount}%</span>}
      </div>
      <button
        type="button"
        disabled={discount === null}
        onClick={() => discount !== null && onAddDiscountBadge(discount)}
        title={discount === null ? "Set an old price higher than the price" : undefined}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-600/15 px-2.5 py-2 text-[11px] font-medium text-violet-200 transition hover:bg-violet-600/25 disabled:opacity-40"
      >
        <BadgePercent className="h-3.5 w-3.5" />
        {discount !== null ? `Add “-${discount}% OFF” badge` : "Add discount badge"}
      </button>
    </div>
  );
}

function RangeField({
  label,
  hint,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-violet-500"
      />
    </Field>
  );
}

function ShapeFields({ element, onChange }: { element: ShapeElement; onChange: (patch: ElementPatch) => void }) {
  const height = element.size * element.aspect;
  return (
    <>
      <Field label="Fill">
        <ColorPicker label="Fill" value={element.color} swatches={COLOR_SWATCHES} onChange={(color) => onChange({ color })} />
      </Field>
      <RangeField
        label="Width"
        hint={`${element.size.toFixed(1)}%`}
        min={SHAPE_SIZE.min}
        max={SHAPE_SIZE.max}
        step={0.5}
        value={element.size}
        onChange={(size) => onChange({ size, aspect: height / size })}
      />
      <RangeField
        label="Height"
        hint={`${height.toFixed(1)}%`}
        min={0.3}
        max={SHAPE_SIZE.max}
        step={0.1}
        value={height}
        onChange={(next) => onChange({ aspect: next / element.size })}
      />
    </>
  );
}

type TypedElement = TextElement | BadgeElement | PriceElement;

function TypographyFields({
  selected,
  onElementChange,
  onAddDiscountBadge,
}: {
  selected: TypedElement;
  onElementChange: (patch: ElementPatch) => void;
  onAddDiscountBadge: (percent: number) => void;
}) {
  const sizeRange = elementSizeRange(selected);
  return (
    <>
      {selected.kind === "price" ? (
        <PriceGenerator element={selected} onChange={onElementChange} onAddDiscountBadge={onAddDiscountBadge} />
      ) : (
        <Field label="Text">
          {selected.kind === "text" ? (
            <textarea
              value={selected.text}
              onChange={(event) => onElementChange({ text: event.target.value })}
              rows={3}
              className={inputClass}
            />
          ) : (
            <input
              value={selected.text}
              onChange={(event) => onElementChange({ text: event.target.value })}
              maxLength={32}
              className={inputClass}
            />
          )}
        </Field>
      )}

      <Field label="Font family">
        <div className="grid grid-cols-3 gap-1.5">
          {BANNER_FONTS.map((font) => {
            const active = font.id === selected.fontId;
            return (
              <button
                key={font.id}
                type="button"
                aria-pressed={active}
                onClick={() => onElementChange({ fontId: font.id })}
                className={`rounded-xl border px-2 py-2 text-left transition ${
                  active
                    ? "border-violet-500/40 bg-gradient-to-r from-violet-600/30 via-indigo-600/30 to-purple-600/30 text-white"
                    : "border-violet-900/30 bg-slate-950/40 text-slate-300 hover:border-violet-500/20 hover:bg-white/[0.05]"
                }`}
              >
                <span className="block text-lg leading-none" style={{ fontFamily: BANNER_FONT_FAMILY[font.id] }}>
                  Aa
                </span>
                <span className="mt-1 block truncate text-[11px] text-slate-400">{font.label}</span>
              </button>
            );
          })}
        </div>
      </Field>

      {selected.kind === "text" && (
        <Field label="Weight">
          <Segmented options={TEXT_WEIGHTS} value={selected.weight} onChange={(weight) => onElementChange({ weight })} />
        </Field>
      )}

      <RangeField
        label="Size"
        hint={`${selected.size.toFixed(1)}%`}
        min={sizeRange.min}
        max={sizeRange.max}
        step={0.2}
        value={selected.size}
        onChange={(size) => onElementChange({ size })}
      />

      {selected.kind !== "text" && (
        <Field label={selected.kind === "badge" ? "Badge background" : "Tag background"}>
          <ColorPicker
            label="Background"
            value={selected.background}
            swatches={COLOR_SWATCHES}
            onChange={(background) => onElementChange({ background })}
          />
        </Field>
      )}

      <Field label="Text color">
        <ColorPicker
          label="Text color"
          value={selected.color}
          swatches={COLOR_SWATCHES}
          onChange={(color) => onElementChange({ color })}
        />
      </Field>

      {selected.kind === "badge" && (
        <Field label="Shape">
          <Segmented options={BADGE_SHAPES} value={selected.shape} onChange={(shape) => onElementChange({ shape })} />
        </Field>
      )}

      {selected.kind === "text" && (
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-violet-900/30 bg-slate-950/40 px-3 py-2.5">
          <span className="text-xs font-medium text-slate-400">Text shadow</span>
          <input
            type="checkbox"
            checked={Boolean(selected.shadow)}
            onChange={(event) => onElementChange({ shadow: event.target.checked })}
            className="h-4 w-4 accent-violet-500"
          />
        </label>
      )}
    </>
  );
}

function ElementInspector(props: InspectorPanelProps & { selected: BannerElement }) {
  const { selected, onElementChange, onAddDiscountBadge, onDeselect, onDelete, onDuplicate, onBringToFront, onSendToBack } =
    props;
  const opacity = selected.opacity ?? 1;

  return (
    <div className="flex h-full flex-col gap-5">
      <div>
        <button
          type="button"
          onClick={onDeselect}
          className="mb-2 inline-flex items-center gap-1 text-[11px] text-slate-500 transition hover:text-slate-300"
        >
          <ArrowLeft className="h-3 w-3" /> Banner settings
        </button>
        <h3 className="text-sm font-semibold text-slate-100">{ELEMENT_TITLES[selected.kind]}</h3>
        <p className="mt-1 text-xs text-slate-400">Drag to move, pull a corner to resize</p>
      </div>

      <div className="space-y-4">
        {selected.kind === "shape" ? (
          <ShapeFields element={selected} onChange={onElementChange} />
        ) : (
          <TypographyFields selected={selected} onElementChange={onElementChange} onAddDiscountBadge={onAddDiscountBadge} />
        )}
        <RangeField
          label="Opacity"
          hint={`${Math.round(opacity * 100)}%`}
          min={0.05}
          max={1}
          step={0.05}
          value={opacity}
          onChange={(value) => onElementChange({ opacity: value })}
        />
      </div>

      <div className="mt-auto grid grid-cols-2 gap-1.5">
        <SecondaryButton onClick={onBringToFront}>
          <BringToFront className="h-3.5 w-3.5" /> Front
        </SecondaryButton>
        <SecondaryButton onClick={onSendToBack}>
          <SendToBack className="h-3.5 w-3.5" /> Back
        </SecondaryButton>
        <SecondaryButton onClick={onDuplicate}>
          <Copy className="h-3.5 w-3.5" /> Duplicate
        </SecondaryButton>
        <SecondaryButton onClick={onDelete} danger>
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </SecondaryButton>
      </div>
    </div>
  );
}

const IMAGE_FITS: readonly { id: ImageFit; label: string }[] = [
  { id: "cover", label: "Fill" },
  { id: "contain", label: "Fit" },
];

function BannerInspector({ doc, hasImage, onDocChange, onAddText, onAddPrice }: InspectorPanelProps) {
  return (
    <div className="flex h-full flex-col gap-5">
      <div>
        <h3 className="text-sm font-semibold text-slate-100">Banner</h3>
        <p className="mt-1 text-xs text-slate-400">Background and layers</p>
      </div>

      <div className="space-y-4">
        <Field label="Background color">
          <ColorPicker
            label="Background"
            value={doc.background}
            swatches={BACKGROUND_SWATCHES}
            onChange={(background) => onDocChange({ background })}
          />
        </Field>

        {hasImage && (
          <>
            <Field label="Product photo">
              <Segmented options={IMAGE_FITS} value={doc.imageFit} onChange={(imageFit) => onDocChange({ imageFit })} />
            </Field>
            <Field label="Photo dimming" hint={`${Math.round(doc.imageDim * 100)}%`}>
              <input
                type="range"
                min={0}
                max={IMAGE_DIM_MAX}
                step={0.05}
                value={doc.imageDim}
                onChange={(event) => onDocChange({ imageDim: Number(event.target.value) })}
                className="w-full accent-violet-500"
              />
            </Field>
          </>
        )}

        <Field label="Add layer">
          <div className="flex gap-1.5">
            <SecondaryButton onClick={onAddText}>
              <Type className="h-3.5 w-3.5" /> Text
            </SecondaryButton>
            <SecondaryButton onClick={onAddPrice}>
              <Tag className="h-3.5 w-3.5" /> Price tag
            </SecondaryButton>
          </div>
        </Field>
      </div>

      <p className="mt-auto flex items-start gap-2 rounded-xl border border-violet-900/30 bg-slate-950/40 p-3 text-[11px] leading-relaxed text-slate-400">
        <MousePointerClick className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-400" />
        Click a layer on the canvas to edit its text, font and colors. Delete removes the selected layer.
      </p>
    </div>
  );
}

export function InspectorPanel(props: InspectorPanelProps) {
  return props.selected ? (
    <ElementInspector {...props} selected={props.selected} />
  ) : (
    <BannerInspector {...props} />
  );
}
