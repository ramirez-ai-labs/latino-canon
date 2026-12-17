import Link from "next/link";
import { Suspense } from "react";
import { SearchBar } from "@/components/SearchBar";
import { Billboard } from "@/components/Billboard";
import { TitleCard } from "@/components/TitleCard";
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

/** A rail is a row to browse; the rest of a collection is a click away. */
const RAIL_LIMIT = 12;

function SectionHeader({ title, description, href, linkLabel }: { title: string; description?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-3xl font-bold text-text">{title}</h2>
        {description && <p className="mt-2 text-sm text-muted">{description}</p>}
      </div>
      {href && (
        <Link href={href} className="shrink-0 text-sm font-medium text-muted transition-colors hover:text-accent">
          {linkLabel ?? "See all →"}
        </Link>
      )}
    </div>
  );
}

function CardRail({ cards }: { cards: TitleCardType[] }) {
  return (
    <Rail>
      {cards.map((t, i) => (
        <RailItem key={t.id} className="w-[38vw] sm:w-[180px]" style={{ animation: `slide-in-up 0.6s ease-out ${i * 50}ms both` }}>
          <TitleCard title={t} />
        </RailItem>
      ))}
    </Rail>
  );
}

/** The collection rails, in order. Core Canon is the shortlist, so it leads. */
const RAIL_SLUGS = ["core-canon", "border-stories", "latina-directors", "breakthrough-firsts"];

/** How many Core Canon titles to try for a billboard before giving up: each is a getTitle. */
const BILLBOARD_TRIES = 3;

// Home was seven sections (2026-12-17): hero, a "why we are different" essay, recently
// added, four collection rails holding ~150 cards, and a closing call to action. #375 cut it
// to search first, one rail and collection tiles. Then (same day) the streaming layout: a
// featured-title billboard, the search intro under it, a rail per collection capped at 12
// (a row to browse, not a wall), and the latest additions. Search is also in the header now.
export default async function HomePage() {
  const { collections } = await listCollections().catch(() => ({ collections: [] }));
  const railSlugs = RAIL_SLUGS.filter((slug) => collections.some((c) => c.slug === slug));
  const [rails, recentTitles] = await Promise.all([
    Promise.all(railSlugs.map((slug) => getCollection(slug).catch(() => null))),
    listRecentTitles(5).catch(() => []),
  ]);
  const railCollections = rails.filter((c): c is NonNullable<typeof c> => c !== null && c.items.length > 0);
  const recentCards = recentTitles.map(titleToCard);
  const featured = await pickFeatured(railCollections.find((c) => c.slug === "core-canon")?.items ?? []);

  return (
    <div className="flex flex-col gap-14">
      {featured && <Billboard title={featured.title} backdrop={featured.backdrop} />}

      <section className={`px-2 text-center ${featured ? "" : "pt-10 sm:pt-16"}`}>
        <div className="mx-auto max-w-3xl">
          {/* The project's spirit, not its inclusion rule: some titles qualify by subject,
              star or producer rather than a Latino director (Che, Quinceañera), so the
              credit-verified line below stays the precise claim. */}
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            By us, about us, for us
            <span className="mt-1 block font-normal normal-case tracking-normal italic text-muted" lang="es">
              Por nosotros, sobre nosotros, para nosotros
            </span>
          </p>
          <h1 className="text-balance text-4xl font-800 leading-tight tracking-tight sm:text-5xl">
            The Latino film canon, <span className="italic text-accent">searchable.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-balance text-base leading-relaxed text-muted sm:text-lg">
            Latino-directed, Latino-created and Latino-centered film and TV. Describe it the way you
            remember it, in English or Spanish.
          </p>
          <div className="mt-7">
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

      {railCollections.map((c) => (
        <section key={c.slug} id={c.slug}>
          <SectionHeader title={c.title} description={c.description} href={`/collections/${c.slug}`} />
          <CardRail cards={c.items.slice(0, RAIL_LIMIT)} />
        </section>
      ))}

      {recentCards.length > 0 && (
        <section>
          <SectionHeader title="Recently added" description="The newest titles in the canon." href="/search" linkLabel="Browse the full catalog →" />
          <CardRail cards={recentCards} />
        </section>
      )}

      <p className="pb-8 text-center text-sm text-muted">
        How titles qualify, and how the AI here is checked:{" "}
        <Link href="/about" className="text-accent underline-offset-2 hover:underline">About</Link>
        {" · "}
        <Link href="/eval" className="text-accent underline-offset-2 hover:underline">Evals</Link>
      </p>
    </div>
  );
}

/**
 * The billboard's title: one Core Canon title a day, the same for everyone that UTC day,
 * skipping forward past titles with no backdrop (TMDB has none for 40 of 493) or no
 * approved note. Null after BILLBOARD_TRIES misses: the page then opens on the search intro.
 */
async function pickFeatured(items: TitleCardType[]): Promise<{ title: Title; backdrop: string } | null> {
  if (items.length === 0) return null;
  const day = Math.floor(Date.now() / 86_400_000);
  for (let i = 0; i < Math.min(BILLBOARD_TRIES, items.length); i++) {
    const pick = items[(day + i) % items.length]!;
    const title = await getTitle(pick.id).catch(() => null);
    const backdrop = backdropUrl(title?.backdropKey);
    if (title && backdrop && title.blurb?.approved) return { title, backdrop };
  }
  return null;
}
