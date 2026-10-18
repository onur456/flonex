"use client";

import { useState, type DragEvent, type ReactNode } from "react";
import { LayoutTemplate, Proportions, Search, Shapes, Type, type LucideIcon } from "lucide-react";
import { GLASS_TAB_GROUP } from "@/components/ui/GlassTabButton";
import {
  BADGE_LIBRARY,
  BANNER_PRESETS,
  FONT_COMBOS,
  LIBRARY_DRAG_TYPE,
  SHAPE_LIBRARY,
  TEXT_PRESETS,
  encodeLibraryItem,
  type BannerDocument,
  type BannerPresetId,
  type LibraryItemRef,
  type ShapeTemplate,
} from "@/lib/bannerStudio";
import { BANNER_TEMPLATES, type BannerTemplate } from "@/lib/bannerTemplates";
import { BadgeLibrary } from "./BadgeLibrary";
import { BannerPreview } from "./BannerPreview";
import { BANNER_FONT_FAMILY } from "./fonts";
import { PresetPicker } from "./PresetPicker";

type SidebarTab = "templates" | "elements" | "text" | "size";

const TABS: readonly { id: SidebarTab; label: string; icon: LucideIcon }[] = [
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "elements", label: "Elements", icon: Shapes },
  { id: "text", label: "Text", icon: Type },
  { id: "size", label: "Size", icon: Proportions },
];

interface StudioSidebarProps {
  doc: BannerDocument;
  image: HTMLImageElement | null;
  fontsVersion: number;
  onApplyTemplate: (template: BannerTemplate) => void;
  onAddItem: (ref: LibraryItemRef) => void;
  onPresetChange: (id: BannerPresetId) => void;
}

function startLibraryDrag(event: DragEvent<HTMLElement>, ref: LibraryItemRef) {
  event.dataTransfer.setData(LIBRARY_DRAG_TYPE, encodeLibraryItem(ref));
  event.dataTransfer.effectAllowed = "copy";
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <p className="px-0.5 text-[11px] font-semibold uppercase tracking-widest text-slate-500">{children}</p>;
}

function TemplatesPanel({
  presetId,
  image,
  fontsVersion,
  onApply,
}: {
  presetId: BannerPresetId;
  image: HTMLImageElement | null;
  fontsVersion: number;
  onApply: (template: BannerTemplate) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const groups = BANNER_PRESETS.filter((preset) => showAll || preset.id === presetId)
    .map((preset) => ({ preset, items: BANNER_TEMPLATES.filter((item) => item.doc.presetId === preset.id) }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-violet-900/30 bg-slate-950/40 p-1">
        {[
          { value: false, label: "This size" },
          { value: true, label: "All sizes" },
        ].map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={showAll === option.value}
            onClick={() => setShowAll(option.value)}
            className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
              showAll === option.value ? "bg-violet-600/40 text-white" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {groups.map(({ preset, items }) => {
        const wide = preset.width > preset.height;
        return (
          <section key={preset.id} className="space-y-2">
            <SectionTitle>
              {preset.label} <span className="normal-case tracking-normal text-slate-600">{preset.ratio}</span>
            </SectionTitle>
            <div className={`grid gap-2 ${wide ? "grid-cols-1" : "grid-cols-2"}`}>
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onApply(item)}
                  title={`Apply “${item.name}”`}
                  className="group overflow-hidden rounded-xl border border-violet-900/30 bg-slate-950/40 text-left transition hover:border-violet-500/60"
                >
                  <BannerPreview
                    doc={item.doc}
                    width={wide ? 230 : 110}
                    image={image}
                    fontsVersion={fontsVersion}
                    className="block transition group-hover:opacity-90"
                  />
                  <span className="block truncate px-2 py-1.5 text-[11px] text-slate-400 group-hover:text-slate-200">
                    {item.name}
                  </span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      <p className="text-[11px] leading-relaxed text-slate-500">
        Templates replace the current layers. Your product photo stays — press Ctrl+Z to go back.
      </p>
    </div>
  );
}

/** Линии в превью утолщены, а их длина пропорциональна реальной, чтобы варианты различались. */
function shapePreviewDoc(template: ShapeTemplate): BannerDocument {
  const isLine = template.group === "lines";
  const aspect = isLine ? Math.max(template.aspect * 3, 0.05) : template.aspect;
  const size = isLine ? Math.min(84, (template.size / 40) * 84) : 84 / Math.max(1, aspect);
  return {
    presetId: "square",
    background: "transparent",
    imageFit: "cover",
    imageDim: 0,
    elements: [
      {
        id: `preview-${template.id}`,
        kind: "shape",
        x: 0.5,
        y: 0.5,
        size,
        aspect,
        figure: template.figure,
        color: "#c4b5fd",
      },
    ],
  };
}

const SHAPE_PREVIEWS = new Map(SHAPE_LIBRARY.map((template) => [template.id, shapePreviewDoc(template)]));

function ShapeGrid({
  shapes,
  fontsVersion,
  onAdd,
}: {
  shapes: readonly ShapeTemplate[];
  fontsVersion: number;
  onAdd: (ref: LibraryItemRef) => void;
}) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {shapes.map((shape) => {
        const ref: LibraryItemRef = { kind: "shape", id: shape.id };
        return (
          <button
            key={shape.id}
            type="button"
            draggable
            onDragStart={(event) => startLibraryDrag(event, ref)}
            onClick={() => onAdd(ref)}
            title={shape.label}
            aria-label={`Add ${shape.label.toLowerCase()}`}
            className="flex aspect-square cursor-grab items-center justify-center rounded-xl border border-violet-900/30 bg-slate-950/50 transition hover:border-violet-500/50 hover:bg-white/[0.04] active:cursor-grabbing"
          >
            <BannerPreview doc={SHAPE_PREVIEWS.get(shape.id)!} width={36} fontsVersion={fontsVersion} />
          </button>
        );
      })}
    </div>
  );
}

function ElementsPanel({ fontsVersion, onAdd }: { fontsVersion: number; onAdd: (ref: LibraryItemRef) => void }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = (label: string) => !needle || label.toLowerCase().includes(needle);
  const shapes = SHAPE_LIBRARY.filter((shape) => shape.group === "shapes" && matches(shape.label));
  const lines = SHAPE_LIBRARY.filter((shape) => shape.group === "lines" && matches(shape.label));
  const badges = BADGE_LIBRARY.filter((badge) => matches(badge.text));

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 rounded-xl border border-violet-900/30 bg-slate-950/60 px-3 py-2 focus-within:border-violet-500/50">
        <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search elements"
          className="w-full bg-transparent text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none"
        />
      </label>

      {shapes.length > 0 && (
        <section className="space-y-2">
          <SectionTitle>Shapes</SectionTitle>
          <ShapeGrid shapes={shapes} fontsVersion={fontsVersion} onAdd={onAdd} />
        </section>
      )}
      {lines.length > 0 && (
        <section className="space-y-2">
          <SectionTitle>Lines</SectionTitle>
          <ShapeGrid shapes={lines} fontsVersion={fontsVersion} onAdd={onAdd} />
        </section>
      )}
      {badges.length > 0 && (
        <section className="space-y-2">
          <SectionTitle>Marketing badges</SectionTitle>
          <BadgeLibrary badges={badges} onAdd={(badge) => onAdd({ kind: "badge", id: badge.id })} />
        </section>
      )}
      {shapes.length + lines.length + badges.length === 0 ? (
        <p className="text-[11px] text-slate-500">Nothing matches “{query.trim()}”.</p>
      ) : (
        <p className="text-[11px] leading-relaxed text-slate-500">Drag onto the canvas or click to add.</p>
      )}
    </div>
  );
}

const TEXT_PRESET_CLASS: Record<string, string> = {
  heading: "text-xl font-extrabold",
  subheading: "text-base font-semibold",
  body: "text-xs",
};

function TextPanel({ onAdd }: { onAdd: (ref: LibraryItemRef) => void }) {
  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <SectionTitle>Default text styles</SectionTitle>
        {TEXT_PRESETS.map((preset) => {
          const ref: LibraryItemRef = { kind: "text", id: preset.id };
          return (
            <button
              key={preset.id}
              type="button"
              draggable
              onDragStart={(event) => startLibraryDrag(event, ref)}
              onClick={() => onAdd(ref)}
              style={{ fontFamily: BANNER_FONT_FAMILY[preset.fontId] }}
              className={`block w-full cursor-grab rounded-xl border border-violet-900/30 bg-slate-950/50 px-3 py-2.5 text-left text-slate-100 transition hover:border-violet-500/50 hover:bg-white/[0.04] active:cursor-grabbing ${TEXT_PRESET_CLASS[preset.id]}`}
            >
              {preset.label}
            </button>
          );
        })}
      </section>

      <section className="space-y-2">
        <SectionTitle>Font combinations</SectionTitle>
        <div className="grid grid-cols-2 gap-2">
          {FONT_COMBOS.map((combo) => {
            const ref: LibraryItemRef = { kind: "combo", id: combo.id };
            return (
              <button
                key={combo.id}
                type="button"
                draggable
                onDragStart={(event) => startLibraryDrag(event, ref)}
                onClick={() => onAdd(ref)}
                title={combo.label}
                className="flex aspect-[4/3] cursor-grab flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-violet-900/30 bg-slate-950/60 px-2 text-center text-white transition hover:border-violet-500/50 hover:bg-white/[0.04] active:cursor-grabbing"
              >
                {combo.parts.map((part) => (
                  <span
                    key={part.text}
                    className="block max-w-full break-words leading-none"
                    style={{
                      fontFamily: BANNER_FONT_FAMILY[part.fontId],
                      fontWeight: part.weight,
                      fontSize: Math.max(7, part.size * 1.35),
                    }}
                  >
                    {part.text}
                  </span>
                ))}
              </button>
            );
          })}
        </div>
      </section>
      <p className="text-[11px] leading-relaxed text-slate-500">Drag onto the canvas or click to add, then edit the text on the right.</p>
    </div>
  );
}

export function StudioSidebar({ doc, image, fontsVersion, onApplyTemplate, onAddItem, onPresetChange }: StudioSidebarProps) {
  const [tab, setTab] = useState<SidebarTab>("templates");

  return (
    <div className="flex shrink-0 gap-2">
      <nav aria-label="Studio tools" className={`${GLASS_TAB_GROUP} flex w-[4.25rem] flex-col gap-1 p-1.5`}>
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[10px] font-medium transition ${
                active
                  ? "bg-gradient-to-b from-violet-600/40 to-indigo-600/30 text-white ring-1 ring-violet-500/40"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              {label}
            </button>
          );
        })}
      </nav>

      <div className={`${GLASS_TAB_GROUP} w-64 overflow-y-auto p-3`}>
        {tab === "templates" && (
          <TemplatesPanel presetId={doc.presetId} image={image} fontsVersion={fontsVersion} onApply={onApplyTemplate} />
        )}
        {tab === "elements" && <ElementsPanel fontsVersion={fontsVersion} onAdd={onAddItem} />}
        {tab === "text" && <TextPanel onAdd={onAddItem} />}
        {tab === "size" && (
          <div className="space-y-3">
            <SectionTitle>Banner size</SectionTitle>
            <PresetPicker value={doc.presetId} onChange={onPresetChange} />
            <p className="text-[11px] leading-relaxed text-slate-500">
              Layers keep their relative position and scale when you switch sizes.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
