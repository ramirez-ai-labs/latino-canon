"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Search in the header, where streaming apps keep it (2026-12-17): an icon that opens into
 * a box, Netflix-style, and closes again when left empty. Hidden on /search, which has its
 * own full-width box with filters.
 */
export function HeaderSearch() {
  const pathname = usePathname();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  if (pathname.startsWith("/search")) return null;

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const query = q.trim();
        router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
      }}
      className={cn(
        "flex items-center border transition-colors duration-300",
        open ? "border-text/80 bg-bg/80" : "border-transparent",
      )}
    >
      <button
        type={open ? "submit" : "button"}
        aria-label={open ? "Search" : "Open search"}
        onClick={() => {
          if (!open) {
            setOpen(true);
            requestAnimationFrame(() => input.current?.focus());
          }
        }}
        className="flex size-9 shrink-0 items-center justify-center text-text"
      >
        <Search className="size-5" aria-hidden />
      </button>
      <input
        ref={input}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onBlur={() => !q && setOpen(false)}
        onKeyDown={(e) => e.key === "Escape" && (setQ(""), setOpen(false))}
        tabIndex={open ? 0 : -1}
        placeholder="Titles, people, plots"
        aria-label="Search Latino films and series"
        className={cn(
          "bg-transparent text-sm text-text placeholder:text-muted transition-[width,padding] duration-300 focus:outline-none",
          open ? "w-40 pr-2 sm:w-60" : "w-0 p-0",
        )}
      />
    </form>
  );
}
