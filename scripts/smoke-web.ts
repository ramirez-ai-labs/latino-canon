/**
 * Smoke test for the deployed web app: fetches the pages a reader actually uses and checks
 * each renders what it should. Runs in deploy-web.yml after every deploy; apps/web has no
 * unit tests, and the OpenNext build can pass while a page throws at request time.
 *
 *   WEB_URL=https://latino-canon-web.ai-builders-studio-latinx.workers.dev pnpm exec tsx scripts/smoke-web.ts
 *
 * Zero Workers AI neurons: search is checked by browsing (a filter, no query), which skips
 * the query rewrite and the embedding; title, Evals and About pages only read D1/Vectorize.
 *
 * Themes: light/dark is chosen in the browser (localStorage + an inline script), so the
 * server sends one HTML for both. What CI can verify is that both halves ship - the init
 * script in the page and both palettes in the stylesheet - which is what breaks if the
 * theme wiring regresses. A new deploy can take a few seconds to serve everywhere, so each
 * check retries before it fails.
 */
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const BASE = (process.env.WEB_URL ?? "https://latino-canon-web.ai-builders-studio-latinx.workers.dev").replace(/\/$/, "");
const ATTEMPTS = Number(process.env.SMOKE_ATTEMPTS ?? 6);
const RETRY_MS = 10_000;
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };

interface Page {
  status: number;
  html: string;
}

async function get(path: string): Promise<Page> {
  const res = await fetch(`${BASE}${path}`, { redirect: "follow", headers: { "user-agent": "latino-canon-smoke" } });
  return { status: res.status, html: await res.text() };
}

/** Returns a failure reason, or null when the page is right. */
type Check = { name: string; run: () => Promise<string | null> };

const expectPage = (path: string, status: number, needles: (string | RegExp)[]) => async (): Promise<string | null> => {
  const page = await get(path);
  if (page.status !== status) return `HTTP ${page.status}, expected ${status}`;
  const missing = needles.filter((n) => (typeof n === "string" ? !page.html.includes(n) : !n.test(page.html)));
  return missing.length ? `missing ${missing.map(String).join(", ")}` : null;
};

const CHECKS: Check[] = [
  { name: "home", run: expectPage("/", 200, ["Latino", "searchable", "lc-theme"]) },
  // Browsing, not a query: renders the search page and result cards with no AI call.
  { name: "search (browse series)", run: expectPage("/search?kind=series", 200, [/href="\/title\/[a-z0-9-]+"/]) },
  // Filter options come from GET /titles/facets: a country and a decade the old hard-coded
  // lists left out (added in the Latin American expansion) must be offered. Since #342 the
  // "Released" filter's values are year ranges, and a year with 25+ titles gets its own
  // option (releaseOptions) - this check still expected the old `value="1930"` and failed
  // the first deploy after #342, though the page was fine.
  {
    name: "search filters from the catalog",
    run: expectPage("/search", 200, [
      /<option value="BO">Bolivia<\/option>/,
      /<option value="1930-1939">1930s<\/option>/,
      /<option value="(\d{4})-\1">\1<\/option>/,
      'aria-label="Sort"',
    ]),
  },
  // Only the canon's countries (US, Spain, Latin America): co-producers TMDB lists, like
  // France, must not be offered (CANON_COUNTRIES in packages/core facets.ts).
  {
    name: "country filter is the canon's scope",
    run: async () => {
      const page = await get("/search");
      if (page.status !== 200) return `HTTP ${page.status}, expected 200`;
      return /<option value="FR">/.test(page.html) ? "offers France, a co-producer outside the canon's scope" : null;
    },
  },
  // Where to watch: a TMDB watch link, or the "not available" line when TMDB lists no US offers.
  { name: "title page", run: expectPage("/title/coco-2017", 200, ["Coco", "Why it matters", /More like this|Related titles/, /themoviedb\.org\/movie\/\d+\/watch\?locale=US|Not available/]) },
  // The nav's four links (2026-12-17): /collections was a 404 behind a home-page anchor, and
  // /catalog duplicated /search, so it redirects there keeping its filters.
  { name: "collections index", run: expectPage("/collections", 200, ["Collections", 'href="/collections/core-canon"']) },
  { name: "catalog redirects to search", run: async () => {
      const res = await fetch(`${BASE}/catalog?kind=series`, { redirect: "manual", headers: { "user-agent": "latino-canon-smoke" } });
      const to = res.headers.get("location") ?? "";
      return res.status === 308 && /\/search\?kind=series$/.test(to) ? null : `HTTP ${res.status} to "${to}", expected 308 to /search?kind=series`;
    } },
  { name: "nav", run: expectPage("/", 200, ['href="/search"', 'href="/collections"', 'href="/how-ai-works"', 'href="/eval"', 'href="/about"']) },
  // The streaming home (2026-12-17): a rail per collection, and search in the header
  // (role="search" is the header's form - the hero's SearchBar has none).
  { name: "home rails + header search", run: expectPage("/", 200, ['href="/collections/border-stories"', 'href="/collections/breakthrough-firsts"', 'role="search"']) },
  { name: "evals", run: expectPage("/eval", 200, ["Evals", "Search quality over time"]) },
  // The plain-language AI map for the summit audience (2026-12-17), with the talk's story and
  // the 10-minute audit at anchors the slides link to (#went-wrong, #audit).
  { name: "how ai works", run: expectPage("/how-ai-works", 200, ["How AI works here", "What AI does not do here", 'id="went-wrong"', 'id="audit"', "suggest-a-title.yml"]) },
  // The colophon must name this release - the version the deploy was built from.
  { name: "about + edition", run: expectPage("/about", 200, ["About Latino Canon", "Edition", `v${version}`]) },
  { name: "unknown title is a 404", run: expectPage("/title/no-such-title-0000", 404, ["find that page"]) },
  {
    name: "both themes ship",
    run: async () => {
      const home = await get("/");
      if (!/localStorage\.getItem\("lc-theme"\)/.test(home.html)) return "theme init script missing from <head>";
      // Dark is the default (2026-12-17): the init script only ever sets the light theme.
      if (!/==="light"\)document\.documentElement\.dataset\.theme="light"/.test(home.html)) return "init script doesn't apply a stored light choice";
      const css = [...home.html.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g)].map((m) => m[1]!);
      if (css.length === 0) return "no stylesheet linked";
      const sheets = await Promise.all(css.map((href) => get(href).then((p) => p.html)));
      const all = sheets.join("\n");
      const lacks = [
        [/\[data-theme=["']?light["']?\]/, "the light-theme selector"],
        // Papel Picado (2026-12-17): festival blue (dark, the default) and its paper (light).
        [/#0b1530/i, "Papel Picado blue (dark)"],
        [/#f6f8ff/i, "Papel Picado paper (light)"],
      ].filter(([re]) => !(re as RegExp).test(all));
      return lacks.length ? `stylesheet lacks ${lacks.map(([, what]) => what).join(", ")}` : null;
    },
  },
];

async function runWithRetry(check: Check): Promise<string | null> {
  let reason: string | null = "not run";
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      reason = await check.run();
    } catch (err) {
      reason = err instanceof Error ? err.message : String(err);
    }
    if (reason === null) return null;
    if (attempt < ATTEMPTS) await sleep(RETRY_MS);
  }
  return reason;
}

async function main(): Promise<void> {
  console.log(`Smoke-testing ${BASE} (release v${version})`);
  let failed = 0;
  for (const check of CHECKS) {
    const reason = await runWithRetry(check);
    if (reason) failed++;
    console.log(`${reason ? "✗" : "✓"} ${check.name}${reason ? ` - ${reason}` : ""}`);
  }
  if (failed) {
    console.error(`\n${failed} of ${CHECKS.length} checks failed`);
    process.exit(1);
  }
  console.log(`\nAll ${CHECKS.length} checks passed`);
}

void main();
