"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export const THEME_STORAGE_KEY = "lc-theme";
type Theme = "light" | "dark";

/**
 * Dark (Filmoteca's charcoal) is the default for everyone since 2026-12-17; light
 * (Cartelera's paper) is a reader's choice, remembered in localStorage. A reader who had
 * chosen dark already sees no change, and one who chose light keeps it. THEME_INIT_SCRIPT
 * applies the stored choice before first paint, so a light-mode reader never sees a flash
 * of charcoal; this button only has to flip the attribute and remember it.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    if (next === "light") document.documentElement.dataset.theme = "light";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Private mode or blocked storage: the choice lasts for this page view only.
    }
    setTheme(next);
  }

  const dark = theme !== "light";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {/* Before hydration the icon matches the default (dark); the attribute is already right. */}
      {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  );
}

/** Inlined in <head>: applies a stored light choice before first paint. Must stay tiny and dependency-free. */
export const THEME_INIT_SCRIPT = `try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;
