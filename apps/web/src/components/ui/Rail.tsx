"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Netflix-style horizontal row. Native scroll-snap instead of a carousel library - works
 * with touch, trackpad and keyboard for free.
 *
 * Found 2026-12-17: with the scrollbar hidden, a desktop mouse had no way to move a rail -
 * a wheel scrolls the page, not the row. From sm up, arrows page the rail by its visible
 * width; each shows only when there is more to scroll that way. Phones swipe.
 */
export function Rail({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  const page = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: "smooth" });
  };

  return (
    <div className="group/rail relative">
      <div
        ref={ref}
        onScroll={measure}
        className={cn("scrollbar-none -mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-2", className)}
      >
        {children}
      </div>
      <RailArrow dir={-1} hidden={edges.start} onClick={() => page(-1)} />
      <RailArrow dir={1} hidden={edges.end} onClick={() => page(1)} />
    </div>
  );
}

function RailArrow({ dir, hidden, onClick }: { dir: 1 | -1; hidden: boolean; onClick: () => void }) {
  if (hidden) return null;
  const Icon = dir === 1 ? ChevronRight : ChevronLeft;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 1 ? "Scroll right" : "Scroll left"}
      // Over the poster band (cards are 2:3, title text below), not the full card height.
      className={cn(
        "absolute top-[38%] z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-bg/85 text-text opacity-0 shadow-[var(--shadow-lg)] backdrop-blur transition-opacity hover:border-accent hover:text-accent focus-visible:opacity-100 group-hover/rail:opacity-100 sm:flex",
        dir === 1 ? "-right-3" : "-left-3",
      )}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}

export function RailItem({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return <div className={cn("shrink-0 snap-start", className)} style={style}>{children}</div>;
}
