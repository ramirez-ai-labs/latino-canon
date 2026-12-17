"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Search in the header, where streaming apps keep it, so it's one step from any page - not
 * only from the home hero (2026-12-17). Hidden on /search, which has its own full-width
 * box with filters. On phones it's an icon that opens /search, whose box autofocuses.
 */
export function HeaderSearch() {
  const pathname = usePathname();
  const router = useRouter();
  const [q, setQ] = useState("");
  if (pathname.startsWith("/search")) return null;

  return (
    <>
      <Link href="/search" aria-label="Search" className="flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:text-text sm:hidden">
        <Search className="size-5" aria-hidden />
      </Link>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const query = q.trim();
          router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
        }}
        className="hidden items-center gap-2 rounded-full border border-border bg-surface-raised/70 px-3 transition-colors focus-within:border-accent/60 sm:flex"
      >
        <Search className="size-4 shrink-0 text-muted" aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Titles, people, plots"
          aria-label="Search Latino films and series"
          className="w-36 bg-transparent py-1.5 text-sm text-text placeholder:text-muted focus:outline-none lg:w-52"
        />
      </form>
    </>
  );
}
