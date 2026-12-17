import Link from "next/link";
import { Suspense } from "react";
import { SearchBar } from "@/components/SearchBar";
import { CollectionTiles } from "@/components/CollectionTiles";
import { TitleCard } from "@/components/TitleCard";
import { Rail, RailItem } from "@/components/ui/Rail";
import { Backdrop } from "@/components/Backdrop";
import { backdropUrl, getCollection, getTitle, listCollections, listRecentTitles } from "@/lib/api";
import { MODEL_TAG_DISPLAY_THRESHOLD, primaryCreativeLead, stripCitations } from "@latino-canon/core";
import type { TitleCard as TitleCardType } from "@latino-canon/core";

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

/** Core Canon is the one rail on the page; the rest of a collection is a click away. */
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
        <RailItem key={t.id} className="w-[42vw] sm:w-[220px]" style={{ animation: `slide-in-up 0.6s ease-out ${i * 50}ms both` }}>
          <TitleCard title={t} />
        </RailItem>
      ))}
    </Rail>
  );
}

// Home was seven sections (2026-12-17): hero, a "why we are different" essay, recently
// added, four collection rails holding ~150 cards, and a closing call to action. Search
// sat under the essay. It's now search first, one rail, the collections as tiles, and the
// latest additions. The essay's points live on About, where they already were.
export default async function HomePage() {
  const { collections } = await listCollections().catch(() => ({ collections: [] }));
  // Only the Core Canon rail needs its titles; the other collections render as tiles.
  const [core, recentTitles] = await Promise.all([
    collections.some((c) => c.slug === "core-canon") ? getCollection("core-canon").catch(() => null) : Promise.resolve(null),
    listRecentTitles(5).catch(() => []),
  ]);
  const recentCards = recentTitles.map(titleToCard);
  // The hero's backdrop: one Core Canon title a day, the same for everyone that UTC day.
  // A title with no backdrop (TMDB has none, or not cached yet) leaves the plain hero.
  const day = Math.floor(Date.now() / 86_400_000);
  const pick = core && core.items.length > 0 ? core.items[day % core.items.length] : null;
  const featured = pick ? await getTitle(pick.id).catch(() => null) : null;
  const backdrop = backdropUrl(featured?.backdropKey);

  return (
    <div className="flex flex-col gap-16">
      <section className="relative isolate px-6 pb-4 pt-16 text-center sm:px-12 sm:pt-24">
        {backdrop && <Backdrop src={backdrop} className="-top-10 h-[calc(100%+6rem)]" />}
        <div className="relative mx-auto max-w-3xl">
          {/* The project's spirit, not its inclusion rule: some titles qualify by subject,
              star or producer rather than a Latino director (Che, Quinceañera), so the
              credit-verified line below stays the precise claim. */}
          <p className="mb-6 text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            By us, about us, for us
            <span className="mt-1 block font-normal normal-case tracking-normal italic text-muted" lang="es">
              Por nosotros, sobre nosotros, para nosotros
            </span>
          </p>
          <h1 className="text-balance text-5xl font-800 leading-tight tracking-tight sm:text-6xl">
            The Latino film canon,
            <br />
            <span className="italic text-accent">searchable.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-balance text-lg leading-relaxed text-muted">
            Latino-directed, Latino-created and Latino-centered film and TV. Describe it the way you
            remember it, in English or Spanish.
          </p>

          <div className="mt-10">
            <Suspense>
              <SearchBar />
            </Suspense>
          </div>

          <ul className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Example searches">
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

          {featured && backdrop && (
            <Link
              href={`/title/${featured.id}`}
              className="mt-10 inline-block text-xs font-medium uppercase tracking-[0.12em] text-muted transition-colors hover:text-accent"
            >
              From the Core Canon: <span className="normal-case tracking-normal text-text">{featured.title}</span> ({featured.yearStart}) →
            </Link>
          )}
        </div>
      </section>

      {core && core.items.length > 0 && (
        <section>
          <SectionHeader title={core.title} description={core.description} href={`/collections/${core.slug}`} />
          <CardRail cards={core.items.slice(0, RAIL_LIMIT)} />
        </section>
      )}

      {collections.length > 0 && (
        // id kept so old /#collections links still land here (the nav now goes to /collections).
        <section id="collections">
          <SectionHeader title="Collections" href="/search" linkLabel="Browse the full catalog →" />
          <CollectionTiles collections={collections} />
        </section>
      )}

      {recentCards.length > 0 && (
        <section>
          <SectionHeader title="Recently added" description="The newest titles in the canon." />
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
