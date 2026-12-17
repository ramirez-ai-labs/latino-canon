import Link from "next/link";
import { GROUNDEDNESS_MIN_VALID_JUDGE_VERSION, INCLUSION_TYPE_LABELS, INCLUSION_TYPES } from "@latino-canon/core";
import { listEvalRuns } from "@/lib/api";

export const metadata = { title: "About" };
// The colophon reads live numbers (catalog size, latest evals) from the api.
export const dynamic = "force-dynamic";

const REPO = "https://github.com/ramirez-ai-labs/latino-canon";
const MCP_URL = "https://latino-canon-mcp.ai-builders-studio-latinx.workers.dev/mcp";

/** The release this build is, from the root package.json via next.config (RELEASE_VERSION). */
const version = process.env.RELEASE_VERSION;

async function colophonNumbers() {
  const [retrieval, groundedness] = await Promise.all([
    listEvalRuns(1, "retrieval").catch(() => ({ runs: [] })),
    listEvalRuns(10, "groundedness").catch(() => ({ runs: [] })),
  ]);
  const search = retrieval.runs[0];
  const blurbs = groundedness.runs.find((r) => (r.metrics.judgeVersion ?? 1) >= GROUNDEDNESS_MIN_VALID_JUDGE_VERSION);
  // The latest retrieval run records the catalog it ran against - a live count without
  // another api call on every About view.
  const catalogSize = (search?.details as { catalogSize?: number } | null)?.catalogSize;
  return {
    recall5: search?.metrics["hybrid.recall@5"] ?? search?.meanScore ?? null,
    queries: search?.n,
    groundedness: blurbs?.meanScore ?? null,
    catalogSize,
  };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-4 border-t border-border py-2.5 first:border-t-0">
      <dt className="pt-0.5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted">{label}</dt>
      <dd className="text-[0.9rem] text-text">{children}</dd>
    </div>
  );
}

const linkClass = "text-accent underline-offset-2 hover:underline";

function SourceRow({ what, source, detail }: { what: string; source: React.ReactNode; detail: string }) {
  return (
    <div className="grid gap-1 p-3.5 sm:grid-cols-[13rem_1fr] sm:gap-4">
      <dt className="text-sm font-semibold text-text">{what}</dt>
      <dd className="space-y-1">
        <p className="text-[0.95rem] text-text">{source}</p>
        <p className="text-sm leading-relaxed text-muted">{detail}</p>
      </dd>
    </div>
  );
}

export default async function AboutPage() {
  const n = await colophonNumbers();
  // Mid-sentence case, but "Latino" is a proper noun: "Latino-directed, … about the community".
  const types = INCLUSION_TYPES.map((t) => INCLUSION_TYPE_LABELS[t]).map((l) =>
    l.startsWith("Latin") ? l : l.charAt(0).toLowerCase() + l.slice(1),
  );

  return (
    <article className="max-w-2xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">About Latino Canon</h1>
      <p className="text-[0.95rem] leading-relaxed text-text/90">
        Latino Canon indexes Latino-led films and series and makes them searchable by plot, theme, era, or
        filmmaker — in English or Spanish.
      </p>
      <div>
        <h2 className="mb-2 text-xl font-semibold">How a title qualifies</h2>
        <p className="text-[0.95rem] leading-relaxed text-text/90">
          Every title carries at least one <em>inclusion type</em>: {types.slice(0, -1).join(", ")}, or {types[types.length - 1]}. Curated titles carry an editor&apos;s tags; a classifier proposes
          them for the rest, and low-confidence calls go to an editor. The tag and where it came from are shown on
          every title.
        </p>
      </div>
      <div>
        <h2 className="mb-2 text-xl font-semibold">AI, disclosed</h2>
        <p className="text-[0.95rem] leading-relaxed text-text/90">
          AI powers search, suggests tags, and drafts the &ldquo;why it matters&rdquo; notes from cited sources. A
          person or an AI fact-checker approves every note before it&apos;s shown, and AI never decides which films
          belong. Every AI job, and who checks it:{" "}
          <Link href="/how-ai-works" className={linkClass}>
            How AI works here
          </Link>
          . Test results:{" "}
          <Link href="/eval" className={linkClass}>
            Evals
          </Link>
          .
        </p>
      </div>
      {/* TMDB's API terms require visible attribution; until this section the site credited
          neither TMDB nor OMDb anywhere, though every synopsis, poster and credit comes from them. */}
      {/* Where each kind of fact comes from, one row per source of truth (2026-12-17). The
          notes cite sources claim by claim; this is the map behind those citations. Keep it in
          step with apps/ingest/src/sources (tmdb.ts, omdb.ts) and the seed CRITERIA.md. */}
      <div>
        <h2 className="mb-2 text-xl font-semibold">Where the facts come from</h2>
        <p className="mb-3 text-[0.95rem] leading-relaxed text-text/90">
          Every fact on this site has one source of truth. Notes cite theirs claim by claim, and each citation links
          back to the page it came from.
        </p>
        <dl className="divide-y divide-border rounded-lg border border-border">
          <SourceRow
            what="Which titles are in the canon, and why"
            source={
              <>
                Editors, checking every credit against the{" "}
                <a href={`${REPO}/blob/main/apps/ingest/src/seed/CRITERIA.md`} className={linkClass}>
                  published inclusion policy
                </a>
              </>
            }
            detail="Credits and heritage are confirmed in a second source - press coverage, Wikipedia or Wikidata, a filmmaker's own biography - never taken from one database or guessed from a name."
          />
          <SourceRow
            what="Synopsis, cast and crew, year, genres, countries, posters"
            source={
              <a href="https://www.themoviedb.org/" className={linkClass} target="_blank" rel="noopener noreferrer">
                The Movie Database (TMDB)
              </a>
            }
            detail="This product uses the TMDB API but is not endorsed or certified by TMDB. Countries are where a title was produced, as TMDB records it."
          />
          <SourceRow
            what="Award counts"
            source={
              <>
                <a href="https://www.omdbapi.com/" className={linkClass} target="_blank" rel="noopener noreferrer">
                  OMDb
                </a>
                , reporting IMDb&apos;s awards record
              </>
            }
            detail="Linked to the title's awards page on IMDb, where it can be checked."
          />
          <SourceRow
            what="Where to watch"
            source={
              <>
                TMDB, with data from{" "}
                <a href="https://www.justwatch.com/" className={linkClass} target="_blank" rel="noopener noreferrer">
                  JustWatch
                </a>
              </>
            }
            detail="The site links to TMDB's watch page rather than listing offers, which change daily."
          />
          <SourceRow
            what="Tags, notes and the mature-content flag"
            source={
              <>
                AI, from the sources above -{" "}
                <Link href="/how-ai-works" className={linkClass}>
                  how it&apos;s checked
                </Link>
              </>
            }
            detail="A tag says whether an editor or the AI added it. A note uses only the facts above and is shown once every claim is backed by one."
          />
        </dl>
        <p className="mt-3 text-sm text-muted">
          When databases disagree - a director missing from one, a different country - an editor checks a third source,
          and an editor&apos;s call wins. Spot a wrong fact?{" "}
          <a href={`${REPO}/issues`} className={linkClass}>
            Tell us on GitHub
          </a>
          .
        </p>
      </div>

      {/* Colophon: the edition line of a printed program - what you're looking at, and how current it is. */}
      <footer className="border-t-[1.5px] border-ink-rule pt-4">
        <dl>
          {version && (
            <Row label="Edition">
              v{version} ·{" "}
              <a href={`${REPO}/releases/tag/latino-canon-v${version}`} className={linkClass}>
                Release notes
              </a>
            </Row>
          )}
          {n.catalogSize != null && <Row label="Catalog">{n.catalogSize} titles live</Row>}
          {(n.recall5 != null || n.groundedness != null) && (
            <Row label="Evals">
              {n.recall5 != null && (
                <>
                  Search recall@5 {n.recall5.toFixed(3)}
                  {n.queries ? ` on ${n.queries} queries` : ""}
                </>
              )}
              {n.recall5 != null && n.groundedness != null && " · "}
              {n.groundedness != null && <>Blurb groundedness {n.groundedness.toFixed(3)}</>} ·{" "}
              <Link href="/eval" className={linkClass}>
                Evals
              </Link>
            </Row>
          )}
          <Row label="For AI">
            Connect Claude, ChatGPT or Cursor over MCP:{" "}
            <code className="break-all rounded bg-surface px-1.5 py-0.5 text-[0.8rem]">{MCP_URL}</code> ·{" "}
            <a href={`${REPO}/blob/main/docs/MCP.md`} className={linkClass}>
              How
            </a>
          </Row>
          <Row label="Source">
            <a href={REPO} className={linkClass}>
              github.com/ramirez-ai-labs/latino-canon
            </a>
          </Row>
        </dl>
      </footer>
    </article>
  );
}
