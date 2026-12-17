"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { HeaderSearch } from "@/components/HeaderSearch";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { cn } from "@/lib/utils";

// Home plus four (2026-12-17). Explore and Catalog were the same browse page twice, and
// Collections was a scroll to the home page. /catalog now redirects to /search.
// "How AI works" sits before Evals: where the AI is comes before how well it scores.
const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/search", label: "Search" },
  { href: "/collections", label: "Collections" },
  { href: "/how-ai-works", label: "How AI works" },
  { href: "/eval", label: "Evals" },
  { href: "/about", label: "About" },
];

/**
 * Netflix's header shape (2026-12-17): full width, links beside the logo, search and
 * settings at the right, and transparent at the top of the page - a gradient, so the
 * home billboard's art runs up behind it - turning solid once the page scrolls.
 * Phones get the links on a second row.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header
      className={cn(
        "sticky top-0 z-50 transition-colors duration-500",
        scrolled ? "bg-bg shadow-[0_1px_0_var(--border)]" : "bg-linear-to-b from-bg/85 to-transparent",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-8 gap-y-1 px-[4vw] py-3 sm:h-16 sm:flex-nowrap sm:py-0">
        <Link href="/" className="font-display text-[1.4rem] font-black tracking-tight">
          Latino <span className="text-accent">Canon</span>
        </Link>
        <nav className="scrollbar-none order-last -mx-[4vw] flex w-[calc(100%+8vw)] gap-5 overflow-x-auto px-[4vw] text-sm sm:order-none sm:mx-0 sm:w-auto sm:px-0">
          {NAV_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active(l.href) ? "page" : undefined}
              className={cn(
                "shrink-0 py-1 transition-colors",
                active(l.href) ? "font-semibold text-text" : "text-text/75 hover:text-text/55",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <HeaderSearch />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
