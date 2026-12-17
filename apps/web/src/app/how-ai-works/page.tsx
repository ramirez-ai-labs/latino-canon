import Link from "next/link";
import { GROUNDEDNESS_MIN_VALID_JUDGE_VERSION } from "@latino-canon/core";
import { listEvalRuns } from "@/lib/api";

export const metadata = { title: "How AI works here" };
// Reads the latest search and notes scores from the api, like About's colophon.
export const dynamic = "force-dynamic";

/**
 * The plain-language map of where AI is used (2026-12-17). Evals answers "how well does it
 * work?" for people who already know where the AI is; the Latino AI Summit audience
 * needs "where is it, and who checks it?" first. Every job gets the same five answers, in
 * everyday words - no BM25, embeddings or recall@k here; the Evals tab each card links to
 * has those. Keep the claims in step with the code: models in packages/core/src/llm.ts,
 * the inclusion policy in apps/ingest/src/seed/CRITERIA.md.
 */

async function latestScores() {
  const [retrieval, groundedness] = await Promise.all([
    listEvalRuns(1, "retrieval").catch(() => ({ runs: [] })),
    listEvalRuns(10, "groundedness").catch(() => ({ runs: [] })),
  ]);
  const search = retrieval.runs[0];
  const notes = groundedness.runs.find((r) => (r.metrics.judgeVersion ?? 1) >= GROUNDEDNESS_MIN_VALID_JUDGE_VERSION);
  return {
    search: search?.metrics["hybrid.recall@5"] ?? search?.meanScore ?? null,
    notes: notes?.meanScore ?? null,
  };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

type Job = {
  title: string;
  does: React.ReactNode;
  see: React.ReactNode;
  wrong: React.ReactNode;
  check: React.ReactNode;
  person: React.ReactNode;
  evalTab?: string;
};

function JobCard({ job, n }: { job: Job; n: number }) {
  const rows: [string, React.ReactNode][] = [
    ["What it does", job.does],
    ["Where you'll see it", job.see],
    ["What could go wrong", job.wrong],
    ["How we check", job.check],
    ["Where a person decides", job.person],
  ];
  return (
    <section className="rounded-lg border border-border bg-surface p-5">
      <h2 className="mb-3 flex items-baseline gap-3 text-xl font-semibold">
        <span className="font-display text-accent">{n}</span>
        {job.title}
      </h2>
      <dl className="space-y-2.5">
        {rows.map(([label, body]) => (
          <div key={label} className="grid gap-1 sm:grid-cols-[11rem_1fr] sm:gap-4">
            <dt className="pt-0.5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted">{label}</dt>
            <dd className="text-[0.95rem] leading-relaxed text-text/90">{body}</dd>
          </div>
        ))}
      </dl>
      {job.evalTab && (
        <p className="mt-4 text-sm">
          <Link href={`/eval?tab=${job.evalTab}`} className={linkClass}>
            See the test results →
          </Link>
        </p>
      )}
    </section>
  );
}

const linkClass = "text-accent underline-offset-2 hover:underline";

export default async function HowAiWorksPage() {
  const s = await latestScores();

  const jobs: Job[] = [
    {
      title: "Understanding your search",
      does: (
        <>
          Reads what you type - a title, a name, or &ldquo;that movie where the family runs a restaurant&rdquo; - in
          English or Spanish, and finds the films that match its meaning, not just its words.
        </>
      ),
      see: (
        <>
          The search box, and the <em>More like this</em> row on every title page.
        </>
      ),
      wrong: "It can miss the film you meant, or rank it too low, especially for vague or genre-only searches.",
      check: (
        <>
          97 test searches with known right answers run after every code change. A change that makes search worse is
          flagged.
          {s.search != null && <> Right now the right film is in the top 5 for {pct(s.search)} of them.</>} If the AI is
          unavailable, search falls back to plain keyword matching instead of failing.
        </>
      ),
      person: "You do: the results are suggestions, and searching by exact title always puts that title first.",
      evalTab: "search",
    },
    {
      title: "Tagging why a title belongs",
      does: (
        <>
          Suggests <em>how</em> a title is Latino-led: directed by, created by, starring, about the community, and so
          on. It also flags titles with mature content.
        </>
      ),
      see: "The tags on each title page. Hover a tag to see whether an editor, the seed list or the AI added it.",
      wrong: "It can pick the wrong tag, or be unsure.",
      check: "Tags the AI isn't confident about are never shown. They go to a review queue instead.",
      person: "An editor's tag always overrides the AI's. Every tag shows where it came from.",
    },
    {
      title: "Writing “why it matters”",
      does: "Drafts the short note on each title page, using only the sources stored for that title: its synopsis, its director credits and its awards record.",
      see: "The note on a title page. Each claim carries a numbered link to the source behind it.",
      wrong: "It can state something no source supports - a wrong director, a wrong award count.",
      check: (
        <>
          A second AI (next card) checks every claim before the note is shown.
          {s.notes != null && <> In the latest full check, {pct(s.notes)} of claims were backed by their sources.</>}
        </>
      ),
      person: "Any note the checker doesn't fully approve waits for a person, who rewrites it with a source for every claim.",
      evalTab: "blurbs",
    },
    {
      title: "Fact-checking the notes",
      does: "A separate AI reads each note against its sources and marks every claim it can't find support for.",
      see: "You don't see it directly: a note appears only after it passes, or after a person approves it.",
      wrong: "It can be too strict and hold back a correct note. That costs time, not accuracy: a person reviews it.",
      check: (
        <>
          Its instructions are frozen, so a score today means the same as one last month. Every day&apos;s pass rate is
          published.
        </>
      ),
      person: "An editor reviews everything it holds back.",
      evalTab: "daily",
    },
    {
      title: "Working with your AI assistant",
      does: (
        <>
          Lets assistants like Claude, ChatGPT or Cursor search the canon, open a title, find similar films and make
          recommendations. The assistant brings its own AI; the canon only answers its questions.
        </>
      ),
      see: (
        <>
          In your assistant, once you connect it (the address is on the{" "}
          <Link href="/about" className={linkClass}>
            About
          </Link>{" "}
          page).
        </>
      ),
      wrong: "An assistant can pick the wrong lookup, or call the canon for a question that has nothing to do with film.",
      check: "41 test requests, some written to trip a model up, check whether a model uses the canon correctly from its descriptions alone.",
      person: "You do: the assistant answers you, and you can open any title it names here to check it.",
      evalTab: "assistants",
    },
  ];

  return (
    <article className="max-w-3xl space-y-8">
      <header className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">How AI works here</h1>
        <p className="text-lg leading-relaxed text-text/90">
          Latino Canon uses AI for five jobs. For each one, this page says what it does, where you&apos;ll see it, what
          could go wrong, how we check it, and where a person makes the call.
        </p>
      </header>

      {/* The line a community audience most needs to hear, so it comes before the five jobs. */}
      <section className="rounded-lg border-l-4 border-accent bg-surface-raised p-5">
        <h2 className="mb-2 text-xl font-semibold">What AI does not do here</h2>
        <p className="text-[0.95rem] leading-relaxed text-text/90">
          AI does not decide which films belong in the canon. People do, by checking each title&apos;s credits against
          a published inclusion policy. AI helps you find those films and explains why they matter, and it shows its
          sources.
        </p>
      </section>

      <div className="space-y-5">
        {jobs.map((job, i) => (
          <JobCard key={job.title} job={job} n={i + 1} />
        ))}
      </div>

      {/* id="filters": the search page's country note links here. Kept in step with
          apps/api/src/search/filters.ts (filterToSql), packages/core facets.ts (CANON_COUNTRIES)
          and runSearch (inferred filters re-rank, explicit ones exclude). */}
      <section id="filters" className="scroll-mt-24 space-y-4">
        <h2 className="text-xl font-semibold">How the filters work</h2>
        <div className="space-y-2">
          <h3 className="font-semibold">Typed filters reorder. Chosen filters remove.</h3>
          <p className="text-[0.95rem] leading-relaxed text-text/90">
            If you type &ldquo;horror from Argentina&rdquo;, the AI guesses you want Argentine horror and moves those
            titles up - but it hides nothing, because a wrong guess would hide the film you meant. Only a filter you
            pick from a menu removes titles. The AI suggests; you decide.
          </p>
        </div>
        <div className="space-y-2">
          <h3 className="font-semibold">Country means where it was produced</h3>
          <p className="text-[0.95rem] leading-relaxed text-text/90">
            The country filter uses the production countries listed by{" "}
            <a href="https://www.themoviedb.org/" className={linkClass} target="_blank" rel="noopener noreferrer">
              The Movie Database (TMDB)
            </a>
            , not where the story is set or where the filmmakers are from. So:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-[0.95rem] leading-relaxed text-text/90">
            <li>A US-made film about a Mexican-American family is under United States, not Mexico.</li>
            <li>A Mexican director&apos;s Hollywood film is under United States too.</li>
            <li>
              A co-production appears under each of its countries: a Mexican-Argentine film shows up under both.
            </li>
            <li>
              The menu lists only the countries this canon is about: the United States, Spain and Latin America. A
              film co-financed from France is still under Mexico, and its title page names every country, separating
              where it was produced from who co-produced it.
            </li>
          </ul>
        </div>
        <div className="space-y-2">
          <h3 className="font-semibold">The other filters</h3>
          <p className="text-[0.95rem] leading-relaxed text-text/90">
            <strong>Released</strong> is the year it came out (for a series, its first season).{" "}
            <strong>Inclusion type</strong> is how a title is Latino-led - the tags from job 2 above.{" "}
            <strong>Theme</strong> is what a title is about. Choosing several filters keeps titles that match all of them.
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Why show all this</h2>
        <p className="text-[0.95rem] leading-relaxed text-text/90">
          AI gets things wrong. For a canon about who gets represented and how, a confident mistake is worse than none.
          So instead of asking you to trust it, we test every AI job and publish the results, including the weak ones.
          The AI runs on open models, at no cost, and the code is public.
        </p>
        <p className="text-[0.95rem]">
          <Link href="/eval" className={linkClass}>
            See every test result on the Evals page
          </Link>
          {" · "}
          <a href="https://github.com/ramirez-ai-labs/latino-canon" className={linkClass}>
            Read the code
          </a>
        </p>
      </section>
    </article>
  );
}
