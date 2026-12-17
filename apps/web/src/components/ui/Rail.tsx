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
 *
 * `bleed` is the home page's full-width row: 4vw gutters that hold the arrows over the
 * whole card band, page indicators top right, and vertical room for a card that grows
 * on hover (a scroll container clips anything outside its padding box).
 */
export function Rail({ children, className, bleed = false }: { children: React.ReactNode; className?: string; bleed?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ start: true, end: true, page: 0, pages: 1 });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const view = Math.max(1, pageWidth(el));
    setState({
      start: el.scrollLeft <= 4,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
      // At the end the last page can be partial, so the end always lights the last bar.
      page: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 ? Number.MAX_SAFE_INTEGER : Math.round(el.scrollLeft / view),
      // The cards' total width (scrollWidth less the gutters) in pages, rounding a sliver up.
      pages: Math.max(1, Math.ceil((el.scrollWidth - (el.clientWidth - view)) / view - 0.05)),
    });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  const page = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * pageWidth(el), behavior: "smooth" });
  };

  if (!bleed) {
    return (
      <div className="group/rail relative">
        <div ref={ref} onScroll={measure} className={cn("scrollbar-none -mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-2", className)}>
          {children}
        </div>
        {!state.start && <Arrow dir={-1} onClick={() => page(-1)} className="top-[38%] -left-3 size-11 -translate-y-1/2 rounded-full border border-border bg-bg/85 shadow-[var(--shadow-lg)]" />}
        {!state.end && <Arrow dir={1} onClick={() => page(1)} className="top-[38%] -right-3 size-11 -translate-y-1/2 rounded-full border border-border bg-bg/85 shadow-[var(--shadow-lg)]" />}
      </div>
    );
  }

  const scrollable = !(state.start && state.end);
  return (
    <div className="group/rail relative">
      {scrollable && (
        <ol aria-hidden className="absolute right-[4vw] top-0 hidden gap-0.5 opacity-0 transition-opacity group-hover/rail:opacity-100 sm:flex">
          {Array.from({ length: state.pages }, (_, i) => (
            <li key={i} className={cn("h-0.5 w-3.5", i === Math.min(state.page, state.pages - 1) ? "bg-text/90" : "bg-text/25")} />
          ))}
        </ol>
      )}
      <div
        ref={ref}
        onScroll={measure}
        className={cn("scrollbar-none flex snap-x snap-mandatory scroll-px-[4vw] gap-2 overflow-x-auto px-[4vw] py-5", className)}
      >
        {children}
      </div>
      {!state.start && <Arrow dir={-1} onClick={() => page(-1)} className="bottom-5 left-0 top-5 w-[4vw] min-w-8 rounded-r-md bg-bg/60 hover:bg-bg/80" />}
      {!state.end && <Arrow dir={1} onClick={() => page(1)} className="bottom-5 right-0 top-5 w-[4vw] min-w-8 rounded-l-md bg-bg/60 hover:bg-bg/80" />}
    </div>
  );
}

/** One page: the visible width less the gutters, so a page lands on a snap point. */
function pageWidth(el: HTMLElement): number {
  const style = getComputedStyle(el);
  return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

function Arrow({ dir, onClick, className }: { dir: 1 | -1; onClick: () => void; className: string }) {
  const Icon = dir === 1 ? ChevronRight : ChevronLeft;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 1 ? "Scroll right" : "Scroll left"}
      className={cn(
        "absolute z-30 hidden items-center justify-center text-text opacity-0 transition-opacity hover:text-accent focus-visible:opacity-100 group-hover/rail:opacity-100 sm:flex",
        className,
      )}
    >
      <Icon className="size-7 transition-transform hover:scale-125" aria-hidden />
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
