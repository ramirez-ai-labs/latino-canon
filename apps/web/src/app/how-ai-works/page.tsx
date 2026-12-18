import Link from "next/link";
import { GROUNDEDNESS_MIN_VALID_JUDGE_VERSION, type SearchResponse, type Title } from "@latino-canon/core";
import { Journey } from "@/components/how-ai/Journey";
import { NoteCheck } from "@/components/how-ai/NoteCheck";
import { DEMO_QUERIES, SearchDemo, type DemoKey } from "@/components/how-ai/SearchDemo";
import { getTitle, listEvalRuns, search } from "@/lib/api";

export const metadata = { title: "How AI works here" };
// Reads the latest scores, a live search and a live title from the api.
export const dynamic = "force-dynamic";

/**
 * The title whose note is taken apart claim by claim. Encanto: one every audience knows,
 * and a note with four sources - plot, both directors and its Oscar. If it's ever
 * missing or loses its note, that section quietly drops out.
 */
const SHOWCASE_TITLE = "encanto-2021";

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
  const run = retrieval.runs[0];
  const notes = groundedness.runs.find((r) => (r.metrics.judgeVersion ?? 1) >= GROUNDEDNESS_MIN_VALID_JUDGE_VERSION);
  return {
    search: run?.metrics["hybrid.recall@5"] ?? run?.meanScore ?? null,
    notes: notes?.meanScore ?? null,
    notesN: notes?.n ?? null,
    // The retrieval run records the catalog it ran against (as About's colophon reads it).
    catalogSize: (run?.details as { catalogSize?: number } | null)?.catalogSize ?? null,
  };
}

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="border-l-2 border-accent/60 pl-4">
      <div className="font-display text-4xl font-black leading-none tracking-tight sm:text-5xl">{value}</div>
      <div className="mt-1.5 text-sm text-text/75">{label}</div>
    </div>
  );
}

function Chapter({ id, kicker, title, lead, children }: { id?: string; kicker: string; title: string; lead?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-5">
      <div className="max-w-3xl space-y-2">
        <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-accent">{kicker}</p>
        <h2 className="font-display text-3xl font-black tracking-tight sm:text-4xl">{title}</h2>
        {lead && <p className="text-lg leading-relaxed text-text/80">{lead}</p>}
      </div>
      {children}
    </section>
  );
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
      <h3 className="mb-3 flex items-baseline gap-3 text-xl font-semibold">
        <span className="font-display text-accent">{n}</span>
        {job.title}
      </h3>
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

const REPO = "https://github.com/ramirez-ai-labs/latino-canon";
const SUGGEST_URL = `${REPO}/issues/new?template=suggest-a-title.yml`;
const ISSUE_URL = `${REPO}/issues/new`;
const CRITERIA_URL = `${REPO}/blob/main/apps/ingest/src/seed/CRITERIA.md`;

/** Plain-language versions of real incidents. Sources: monitoring.md incidents 9 and 10, the Evals page's invalid runs. */
const WENT_WRONG: { when: string; title: string; what: React.ReactNode; changed: React.ReactNode }[] = [
  {
    when: "September 2026",
    title: "Thirteen films deleted, nine by mistake",
    what: (
      <>
        The movie database this canon draws on answered &ldquo;not found&rdquo; for 13 Latin American titles. We
        believed the error and deleted them, with 161 records tied to them. Nine were fine - <em>La jaula de oro</em>,{" "}
        <em>Tatuagem</em> and the Oscar-nominated <em>O Menino e o Mundo</em> among them - and stayed missing for almost
        a month. Two had wrong IDs and came back corrected. Two still haven&apos;t come back.
      </>
    ),
    changed:
      "No title can leave the canon without a written reason, in a public record. An automated check refuses any change that drops one silently.",
  },
  {
    when: "December 2026",
    title: "33 of 37 series called “the film”",
    what: (
      <>
        The AI that writes each note was never told whether a title was a film or a series, so it guessed &ldquo;the
        film&rdquo;. The fact-checker passed every one: it checks claims against sources, and no source said. The
        catalog knew all along - nobody had connected it.
      </>
    ),
    changed:
      "The AI is now told what kind of work it's writing about, and a check holds back any note that calls a series a film. All 33 notes were rewritten.",
  },
  {
    when: "September 2026",
    title: "A fact-checker that never saw the facts",
    what: (
      <>
        Our second AI scored every note against its sources - except it was handed only labels pointing to the sources,
        not the sources themselves. Its scores measured nothing, and for five days the project&apos;s README published one.
      </>
    ),
    changed: (
      <>
        The checker sees each source&apos;s full text, its version is frozen so scores stay comparable, and the bad runs
        stay on the{" "}
        <Link href="/eval" className={linkClass}>
          Evals page
        </Link>
        , labeled invalid. We correct the record; we don&apos;t delete it.
      </>
    ),
  },
];

const AUDIT_STEPS = [
  { title: "Pick 10 things you'd expect to find", body: "Ten Latina founders in your company's database. Ten Spanish-language songs in your music app. Ten names from your community in your CRM." },
  { title: "Search for them", body: "The way a real person would: with accents, without accents, and in Spanish." },
  { title: "Count what's missing", body: "Write the number down. A gap you've counted is one you can fix, and one you can show someone." },
];

export default async function HowAiWorksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const demo = (DEMO_QUERIES.find((d) => d.key === sp.demo) ?? DEMO_QUERIES[0]).key as DemoKey;
  const demoQuery = DEMO_QUERIES.find((d) => d.key === demo)!.q;
  // One search per view, served from the search cache after the first (keyed on the query
  // and the deployed version), so a talk's worth of phones costs next to nothing.
  const [s, demoRes, showcase] = await Promise.all([
    latestScores(),
    search({ q: demoQuery, limit: 4 }).catch((): SearchResponse | null => null),
    getTitle(SHOWCASE_TITLE).catch((): Title | null => null),
  ]);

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
          More than 100 test searches with known right answers run after every code change. A change that makes search worse is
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
    <article className="space-y-20">
      {/* The opening, sized for a projector as much as a phone: one sentence, then live numbers. */}
      <header className="space-y-10 pt-4">
        <div className="max-w-4xl space-y-5">
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-accent">How AI works here</p>
          <h1 className="font-display text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
            Every place AI touches this canon.{" "}
            <span className="text-accent">And who checks it.</span>
          </h1>
          <p className="max-w-3xl text-lg leading-relaxed text-text/85 sm:text-xl">
            AI helps you find Latino films and explains why each one matters. Below is every job it does, a live look
            at it working, and the people and tests that keep it honest.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {s.catalogSize != null && <Stat value={s.catalogSize} label="films and series, each picked by a person" />}
          <Stat value="5" label="jobs AI does here, all shown below" />
          {s.notes != null && <Stat value={pct(s.notes)} label="of note claims backed by a source, in the latest check" />}
          <Stat value="$0" label="a day to run: free tier, open models" />
        </div>
      </header>

      <Chapter
        kicker="The map"
        title="A title's journey, step by step"
        lead="Each step is marked Person, AI or Public data. The first step is always a person."
      >
        <Journey />
        {/* The line a community audience most needs to hear. */}
        <div className="max-w-3xl rounded-lg border-l-4 border-text/60 bg-surface-raised p-5">
          <h3 className="mb-1 text-lg font-bold">What AI does not do here</h3>
          <p className="text-[0.95rem] leading-relaxed text-text/90">
            AI does not decide which films belong in the canon. People do, by checking each title&apos;s credits
            against a published inclusion policy. AI helps you find those films and explains why they matter - and it
            has to show its sources.
          </p>
        </div>
      </Chapter>

      <Chapter
        id="search-demo"
        kicker="Live"
        title="Watch AI read a search"
        lead="This runs on the real site as you load the page. Pick an example."
      >
        <SearchDemo active={demo} res={demoRes} />
      </Chapter>

      {showcase?.blurb && (
        <Chapter
          id="fact-check"
          kicker="Live"
          title="Watch AI check AI"
          lead={
            <>
              One AI writes each title&apos;s &ldquo;why it matters&rdquo; note. A second AI checks every claim against
              its source. Here&apos;s the real note for <em>{showcase.title}</em>, taken apart.
            </>
          }
        >
          <NoteCheck title={showcase} />
        </Chapter>
      )}

      <Chapter
        kicker="The details"
        title="The five jobs, and who's accountable"
        lead="For each: what it does, where you'll see it, what could go wrong, how we check, and where a person decides."
      >
        <div className="grid gap-5 lg:grid-cols-2">
          {jobs.map((job, i) => (
            <JobCard key={job.title} job={job} n={i + 1} />
          ))}
        </div>
      </Chapter>

      {/* The Latino AI Summit talk's story, on the page the talk sends people to (2026-12-18).
          Each card is an incident in docs/operations/monitoring.md (9, 10) or the invalid
          groundedness runs kept on the Evals page - keep the numbers in step with those. */}
      <Chapter
        id="went-wrong"
        kicker="On the record"
        title="When it went wrong"
        lead="Every AI system gets things wrong. These are three real mistakes from this one, what they cost, and the rule each one left behind."
      >
        <div className="grid gap-5 lg:grid-cols-3">
          {WENT_WRONG.map((w) => (
            <section key={w.title} className="flex flex-col rounded-lg border border-border bg-surface p-5">
              <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted">{w.when}</p>
              <h3 className="mt-1 text-lg font-bold leading-snug">{w.title}</h3>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-text/90">{w.what}</p>
              <p className="mt-4 border-t border-border pt-3 text-[0.95rem] leading-relaxed text-text/90">
                <span className="font-semibold text-accent">What changed: </span>
                {w.changed}
              </p>
            </section>
          ))}
        </div>
      </Chapter>

      <Chapter
        id="audit"
        kicker="Try it yourself"
        title="The 10-minute audit"
        lead="You don't need to write code to find what a system leaves out. Try this on any database, app or AI tool you use or build."
      >
        <ol className="grid gap-5 sm:grid-cols-3">
          {AUDIT_STEPS.map((step, i) => (
            <li key={step.title} className="rounded-lg border border-border bg-surface p-5">
              <span className="font-display text-4xl font-black leading-none text-accent">{i + 1}</span>
              <h3 className="mt-2 text-lg font-bold">{step.title}</h3>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed text-text/90">{step.body}</p>
            </li>
          ))}
        </ol>
        <div className="max-w-3xl space-y-3">
          <p className="text-lg font-semibold">Then ask your team: whose stories aren&apos;t in our data, and who decided that?</p>
          <p className="text-[0.95rem] leading-relaxed text-text/90">
            Try it here first. If a Latino-led film or series you expected is missing, or a fact is wrong,{" "}
            <a href={SUGGEST_URL} className={linkClass} target="_blank" rel="noopener noreferrer">
              suggest a title
            </a>{" "}
            or{" "}
            <a href={ISSUE_URL} className={linkClass} target="_blank" rel="noopener noreferrer">
              report a mistake
            </a>
            . Every suggestion is checked against the{" "}
            <a href={CRITERIA_URL} className={linkClass} target="_blank" rel="noopener noreferrer">
              published inclusion policy
            </a>
            .
          </p>
        </div>
      </Chapter>

      <div className="max-w-3xl space-y-12">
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
      </div>
    </article>
  );
}
