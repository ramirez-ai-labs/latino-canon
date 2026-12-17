import Link from "next/link";
import { Suspense } from "react";
import { SearchBar } from "@/components/SearchBar";
import { Billboard } from "@/components/Billboard";
import { NumberedCard, RowCard } from "@/components/RowCard";
import { ChevronRight } from "lucide-react";
import { Rail, RailItem } from "@/components/ui/Rail";
import { backdropUrl, getCollection, getTitle, listCollections, listRecentTitles } from "@/lib/api";
import { MODEL_TAG_DISPLAY_THRESHOLD, primaryCreativeLead, stripCitations } from "@latino-canon/core";
import type { Title, TitleCard as TitleCardType } from "@latino-canon/core";

/** Same 140-char cut as the api's card teaser (db/cards.ts). */
function teaser(text: string): string {
  return text.length <= 140 ? text : `${text.substring(0, 140)}…`;
}

export const dynamic = "force-dynamic";

/* eslint-disable @typescript-eslint/no-explicit-any */
function titleToCard(title: any): TitleCardType {
  const lead = primaryCreativeLead(title.credits);
  const inclusionTypesWithConfidence = title.tags
    .filter((t: any) => t.kind === "inclusion_type" && t.confidence >= MODEL_TAG_DISPLAY_THRESHOLD)
    .map((t: any) => ({ slug: t.slug, confidence: t.confidence }));

  return {
    id: title.id,
    kind: title.kind,
    title: title.title,
    yearStart: title.yearStart,
    yearEnd: title.yearEnd,
    director: lead?.person.name ?? null,
    directorGender: lead?.person.gender ?? null,
    leadActor: title.credits
      .filter((c: any) => c.role === "cast")
      .sort((a: any, b: any) => (a.order ?? 999) - (b.order ?? 999))[0]?.person.name ?? null,
    leadActorGender: title.credits
      .filter((c: any) => c.role === "cast")
      .sort((a: any, b: any) => (a.order ?? 999) - (b.order ?? 999))[0]?.person.gender ?? null,
    posterKey: title.posterKey,
    backdropKey: title.backdropKey,
    blurbTeaser: title.blurb?.text ? teaser(stripCitations(title.blurb.text)) : null,
    inclusionTypes: inclusionTypesWithConfidence.map((t: any) => t.slug),
    inclusionTypesWithConfidence,
    themes: title.tags
      .filter((t: any) => t.kind === "theme")
      .map((t: any) => t.slug),
    score: 0,
    representationHandling: title.representationHandling,
    runtime: title.runtime,
    oscarWin: title.oscarWin,
    genres: title.genres,
    contentAdvisory: title.contentAdvisory,
  };
}

/** Example searches under the hero, each checked against live search on 2026-12-17 (the
 *  right title ranks first). Plot and Spanish queries, the kind the canon is built for.
 *  Genre/decade asks are the weakest query type, so the placeholder isn't one any more. */
const EXAMPLE_QUERIES = [
  "dos hermanas regresan a su viejo barrio en Los Ángeles",
  "cousins trying to save their grandpa's taco shop",
  "brother and sister flee Guatemala for the United States",
];

/** A row is a run to browse; the rest of a collection is a click away. */
const RAIL_LIMIT = 12;

/** The collection rows, in order. Core Canon is the shortlist, so it leads, numbered. */
const RAIL_SLUGS = ["core-canon", "border-stories", "latina-directors", "breakthrough-firsts"];

/** How many billboard picks to try before giving up: each is a getTitle. */
const BILLBOARD_TRIES = 3;

/** Netflix's row title: small and bold, with "Explore all" sliding in on hover. */
function RowHeader({ title, href }: { title: string; href?: string }) {
  return (
    <h2 className="group/row px-[4vw] text-lg font-bold text-text sm:text-xl">
      {href ? (
        <Link href={href} className="inline-flex items-baseline gap-2">
          {title}
          <span className="inline-flex max-w-0 items-center overflow-hidden whitespace-nowrap text-sm font-semibold text-accent opacity-0 transition-all duration-500 group-hover/row:max-w-40 group-hover/row:opacity-100">
            Explore all
          </span>
          <ChevronRight className="size-4 self-center text-accent" aria-hidden />
        </Link>
      ) : (
        title
      )}
    </h2>
  );
}

/** Six landscape tiles across on a wide screen, down to two and a bit on a phone. */
const ROW_ITEM = "w-[44vw] sm:w-[calc((92vw-1rem)/3)] md:w-[calc((92vw-1.5rem)/4)] lg:w-[calc((92vw-2rem)/5)] xl:w-[calc((92vw-2.5rem)/6)]";

function Row({ title, href, cards }: { title: string; href?: string; cards: TitleCardType[] }) {
  return (
    <section>
      <RowHeader title={title} href={href} />
      <Rail bleed>
        {cards.map((t) => (
          <RailItem key={t.id} className={ROW_ITEM}>
            <RowCard title={t} />
          </RailItem>
        ))}
      </Rail>
    </section>
  );
}

// Home, 2026-12-17, in three passes. It was seven sections: hero, an essay, four collection
// rails of ~150 cards and a call to action. #375 cut it to search, one rail and tiles; #380
// added a billboard and a rail per collection. Then, asked to look like Netflix: the page is
// full-bleed, the billboard runs under a transparent header, the first row overlaps it, the
// Core Canon is a numbered row (Netflix's Top 10 shape), and the other rows are landscape
// tiles on the backdrops. Search sits after the first row and in the header.
export default async function HomePage() {
  const { collections } = await listCollections().catch(() => ({ collections: [] }));
  const railSlugs = RAIL_SLUGS.filter((slug) => collections.some((c) => c.slug === slug));
  // The billboard no longer depends on the Core Canon's items, so it loads alongside them.
  const [rails, recentTitles, featured] = await Promise.all([
    Promise.all(railSlugs.map((slug) => getCollection(slug).catch(() => null))),
    listRecentTitles(5).catch(() => []),
    pickFeatured(),
  ]);
  const railCollections = rails.filter((c): c is NonNullable<typeof c> => c !== null && c.items.length > 0);
  const core = railCollections.find((c) => c.slug === "core-canon");
  const others = railCollections.filter((c) => c.slug !== "core-canon");
  const recentCards = recentTitles.map(titleToCard);

  return (
    // Full-bleed, like a streaming home: out of main's max-width, rows on 4vw gutters.
    <div className="-mb-10 ml-[calc(50%-50vw)] w-screen">
      {featured && <Billboard title={featured.title} backdrop={featured.backdrop} />}

      <div className={`relative z-10 flex flex-col gap-8 pb-10 sm:gap-10 ${featured ? "sm:-mt-[7vw]" : "pt-4"}`}>
        {core && (
          <section>
            <RowHeader title="The Core Canon: 10 to start with" href={`/collections/${core.slug}`} />
            <Rail bleed>
              {core.items.slice(0, 10).map((t, i) => (
                <RailItem key={t.id} className="w-[46vw] sm:w-[calc((92vw-1.5rem)/4)] lg:w-[calc((92vw-2rem)/5)] xl:w-[calc((92vw-2.5rem)/6)]">
                  <NumberedCard title={t} n={i + 1} />
                </RailItem>
              ))}
            </Rail>
          </section>
        )}

        <section className="mx-[4vw] rounded-xl border border-border bg-surface/60 px-6 py-8 text-center sm:py-10">
          <div className="mx-auto max-w-3xl">
            {/* The project's spirit, not its inclusion rule: some titles qualify by subject,
                star or producer rather than a Latino director (Che, Quinceañera), so the
                credit-verified line below stays the precise claim. */}
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              By us, about us, for us
              <span className="mt-1 block font-normal normal-case tracking-normal italic text-muted" lang="es">
                Por nosotros, sobre nosotros, para nosotros
              </span>
            </p>
            <h1 className="text-balance font-display text-3xl font-black leading-tight tracking-tight sm:text-4xl">
              The Latino film canon, <span className="italic text-accent">searchable.</span>
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-balance text-sm leading-relaxed text-muted sm:text-base">
              Latino-directed, Latino-created and Latino-centered film and TV. Describe it the way you
              remember it, in English or Spanish.
            </p>
            <div className="mt-6">
              <Suspense>
                <SearchBar />
              </Suspense>
            </div>
            <ul className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Example searches">
              {EXAMPLE_QUERIES.map((q) => (
                <li key={q}>
                  <Link
                    href={`/search?q=${encodeURIComponent(q)}`}
                    className="inline-block rounded-full border border-border px-3 py-1 text-sm text-muted transition-colors hover:border-accent/60 hover:text-accent"
                  >
                    {q}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {others.map((c) => (
          <Row key={c.slug} title={c.title} href={`/collections/${c.slug}`} cards={c.items.slice(0, RAIL_LIMIT)} />
        ))}

        {recentCards.length > 0 && <Row title="Recently added" href="/search" cards={recentCards} />}

        <p className="px-[4vw] pt-4 text-center text-sm text-muted">
          How titles qualify, and how the AI here is checked:{" "}
          <Link href="/about" className="text-accent underline-offset-2 hover:underline">About</Link>
          {" · "}
          <Link href="/eval" className="text-accent underline-offset-2 hover:underline">Evals</Link>
        </p>
      </div>
    </div>
  );
}

/**
 * Titles whose backdrops were checked by eye for the billboard (2026-12-17): the art has to
 * leave the left side for the text and hold up at full width. Left out of the Core Canon:
 * Y tu mamá también (rated mature - not the first thing a home page shows), El Norte (a dim,
 * muddy frame), My Family and Real Women Have Curves (the people sit where the text goes).
 * A title added here needs the same look at its /backdrops/ image first.
 */
const BILLBOARD_IDS = [
  "coco-2017",
  "in-the-heights-2021",
  "selena-1997",
  "stand-and-deliver-1988",
  "machuca-2004",
  "jane-the-virgin-2014",
];

/**
 * The billboard's title: a different pick on each visit, from BILLBOARD_IDS. It was one
 * Core Canon title a day, which read as a fixed page - and the day it landed on Y tu mamá
 * también, that was the site's front door. A pick with no cached backdrop, no approved
 * note or a mature rating is skipped. Null after BILLBOARD_TRIES misses: the page then
 * opens on the first row.
 */
async function pickFeatured(): Promise<{ title: Title; backdrop: string } | null> {
  const start = Math.floor(Math.random() * BILLBOARD_IDS.length);
  for (let i = 0; i < Math.min(BILLBOARD_TRIES, BILLBOARD_IDS.length); i++) {
    const title = await getTitle(BILLBOARD_IDS[(start + i) % BILLBOARD_IDS.length]!).catch(() => null);
    const backdrop = backdropUrl(title?.backdropKey);
    if (title && backdrop && title.blurb?.approved && title.contentAdvisory !== "mature") return { title, backdrop };
  }
  return null;
}
