"use client";

import { encodeLibraryItem, LIBRARY_DRAG_TYPE, type BadgeShape, type BadgeTemplate } from "@/lib/bannerStudio";

interface BadgeLibraryProps {
  badges: readonly BadgeTemplate[];
  onAdd: (template: BadgeTemplate) => void;
}

const SHAPE_CLASS: Record<BadgeShape, string> = {
  pill: "rounded-full px-3 py-1.5",
  tag: "rounded-md px-3 py-1.5",
  circle: "h-12 w-12 rounded-full px-1",
};

export function BadgeLibrary({ badges, onAdd }: BadgeLibraryProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {badges.map((badge) => (
        <button
          key={badge.id}
          type="button"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(LIBRARY_DRAG_TYPE, encodeLibraryItem({ kind: "badge", id: badge.id }));
            event.dataTransfer.effectAllowed = "copy";
          }}
          onClick={() => onAdd(badge)}
          title="Drag onto the canvas or click to add"
          style={{ backgroundColor: badge.background, color: badge.color }}
          className={`inline-flex cursor-grab items-center justify-center text-center text-[11px] font-bold leading-tight shadow-sm ring-1 ring-white/10 transition hover:scale-105 hover:ring-emerald-400/60 active:cursor-grabbing ${SHAPE_CLASS[badge.shape]}`}
        >
          {badge.text}
        </button>
      ))}
    </div>
  );
}
