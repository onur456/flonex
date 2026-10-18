"use client";

import { BADGE_DRAG_TYPE, BADGE_LIBRARY, type BadgeShape, type BadgeTemplate } from "@/lib/bannerStudio";

interface BadgeLibraryProps {
  onAdd: (template: BadgeTemplate) => void;
}

const SHAPE_CLASS: Record<BadgeShape, string> = {
  pill: "rounded-full px-3 py-1.5",
  tag: "rounded-md px-3 py-1.5",
  circle: "h-12 w-12 rounded-full px-1",
};

export function BadgeLibrary({ onAdd }: BadgeLibraryProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {BADGE_LIBRARY.map((badge) => (
        <button
          key={badge.id}
          type="button"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(BADGE_DRAG_TYPE, badge.id);
            event.dataTransfer.effectAllowed = "copy";
          }}
          onClick={() => onAdd(badge)}
          title="Drag onto the canvas or click to add"
          style={{ backgroundColor: badge.background, color: badge.color }}
          className={`inline-flex cursor-grab items-center justify-center text-center text-[11px] font-bold leading-tight shadow-sm ring-1 ring-white/10 transition hover:scale-105 hover:ring-violet-400/60 active:cursor-grabbing ${SHAPE_CLASS[badge.shape]}`}
        >
          {badge.text}
        </button>
      ))}
    </div>
  );
}
