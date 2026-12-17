import Image from "next/image";
import Link from "next/link";
import {
  INCLUSION_TYPE_LABELS,
  isShortFilm,
  ledByLabel,
  REPRESENTATION_HANDLING_LABELS,
  type TitleCard as TitleCardData,
} from "@latino-canon/core";
import { posterUrl } from "@/lib/api";

/** Small labels set on the poster itself, legible on any artwork in either theme. */
export function PosterTag({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <span title={title} className="rounded-md bg-black/75 px-1.5 py-0.5 text-[0.68rem] font-semibold text-white backdrop-blur-sm">
      {children}
    </span>
  );
}

/** What every card shows besides its art: years, a byline and why the title is in the canon.
 *  A contextual entry (Griselda) shows its label instead, and no card may hide it. */
export function cardFacts(title: TitleCardData): { years: string; reasons: string[]; byline: string | null } {
  const years = title.yearEnd && title.yearEnd !== title.yearStart ? `${title.yearStart}–${title.yearEnd}` : `${title.yearStart}`;
  const reasons = title.representationHandling
    ? [REPRESENTATION_HANDLING_LABELS[title.representationHandling]]
    : title.inclusionTypesWithConfidence
        .slice(0, 2)
        .map((t) => (t.slug === "led_by" ? ledByLabel(title.directorGender) : INCLUSION_TYPE_LABELS[t.slug as keyof typeof INCLUSION_TYPE_LABELS]));
  const byline = title.director ?? (title.kind === "film" ? null : title.kind === "series" ? "Series" : "Special");
  return { years, reasons, byline };
}

/**
 * Poster first, the way streaming rows are read (2026-12-17). The card used to carry the
 * blurb teaser and up to seven chips on its face: the model's output, which is the point
 * of the product, but a wall of text in every row. Why a title is in the canon stays on
 * the face as one line under the title; the grounded blurb shows over the poster on hover
 * and focus, and in full on the title page. A contextual entry says so instead (Griselda),
 * because that label must never be hidden.
 */
export function TitleCard({ title, className }: { title: TitleCardData; className?: string }) {
  const { years, reasons, byline } = cardFacts(title);

  return (
    <Link href={`/title/${title.id}`} className={`group block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent ${className ?? ""}`}>
      <div className="relative aspect-2/3 w-full overflow-hidden rounded-lg bg-surface-raised shadow-[var(--shadow-md)] ring-1 ring-white/5 transition-transform duration-300 group-hover:scale-[1.03] group-hover:shadow-[var(--shadow-xl)]">
        <Image
          src={posterUrl(title.posterKey)}
          alt={`${title.title} poster`}
          fill
          sizes="(max-width: 640px) 45vw, (max-width: 1024px) 25vw, 190px"
          className="object-cover"
        />
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {title.yearStart >= 2026 && <PosterTag>New</PosterTag>}
          {title.oscarWin && <PosterTag title={title.oscarWin}>🏆 Oscar</PosterTag>}
          {/* A label, not just the runtime: in a results grid a 14-minute short otherwise
              reads as a feature (the canon's first shorts, #337). */}
          {isShortFilm(title) && <PosterTag title={`${title.runtime} minutes`}>Short · {title.runtime} min</PosterTag>}
        </div>
        {title.blurbTeaser && (
          <div className="absolute inset-0 flex items-end bg-linear-to-t from-black/95 via-black/70 to-transparent p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
            <p className="line-clamp-6 text-[0.8rem] leading-snug text-white/90">{title.blurbTeaser}</p>
          </div>
        )}
      </div>
      <div className="mt-2.5 px-0.5">
        <h3 className="truncate text-[0.92rem] font-semibold text-text">{title.title}</h3>
        <p className="truncate text-xs text-muted">
          {years}
          {byline && ` · ${byline}`}
        </p>
        {reasons.length > 0 && (
          <p className={`mt-0.5 truncate text-xs font-medium ${title.representationHandling ? "text-gold" : "text-accent"}`}>{reasons.join(" · ")}</p>
        )}
      </div>
    </Link>
  );
}
