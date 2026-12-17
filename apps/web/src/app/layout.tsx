import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import Link from "next/link";
import { HeaderSearch } from "@/components/HeaderSearch";
import { THEME_INIT_SCRIPT, ThemeToggle } from "@/components/theme/ThemeToggle";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

// Cartelera's display serif, for headlines and the "why it matters" note.
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
  axes: ["opsz"],
});

export const metadata: Metadata = {
  title: { default: "Latino Canon", template: "%s · Latino Canon" },
  description: "A search experience for Latino-led films and series.",
};

// Four items (2026-12-17). Explore and Catalog were the same browse page twice, and
// Collections was a scroll to the home page. /catalog now redirects to /search.
const NAV_LINKS = [
  { href: "/search", label: "Search" },
  { href: "/collections", label: "Collections" },
  { href: "/eval", label: "Evals" },
  { href: "/about", label: "About" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: THEME_INIT_SCRIPT may set data-theme before React hydrates.
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      {/* overflow-x-clip: full-bleed backdrops are 100vw wide, which includes the scrollbar.
          clip, not hidden, so the sticky header keeps working. */}
      <body className="min-h-screen overflow-x-clip bg-bg text-text antialiased">
        <header className="sticky top-0 z-50 border-b-[1.5px] border-ink-rule bg-bg/85 backdrop-blur-md">
          {/* Phones used to get no nav at all (it was hidden below sm). Now it wraps to a
              second row under the logo; from sm up it sits beside the theme toggle. */}
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-6 py-3.5">
            <Link href="/" className="font-display text-[1.35rem] font-extrabold tracking-tight">
              Latino <span className="text-accent">Canon</span>
            </Link>
            <nav className="order-last flex w-full items-center justify-between text-[0.75rem] font-medium uppercase tracking-[0.08em] text-muted sm:order-none sm:ml-auto sm:w-auto sm:justify-start sm:gap-6 sm:text-[0.8rem]">
              {NAV_LINKS.map((l) => (
                <Link key={l.href} href={l.href} className="py-1 transition-colors hover:text-text">
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              <HeaderSearch />
              <ThemeToggle />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
