import Image from "next/image";
import Link from "next/link";
import { isShortFilm, type TitleCard as TitleCardData } from "@latino-canon/core";
import { backdropUrl, posterUrl } from "@/lib/api";
import { cardFacts, PosterTag } from "@/components/TitleCard";

/**
 * The home rows' landscape tile, Netflix-style (2026-12-17): the title's backdrop with its
 * name set on it, growing on hover to show the year, byline and why it's in the canon. A
 * title with no backdrop (40 of 493: TMDB has none) uses its poster, cropped to the top.
 * A contextual label (Griselda) is on the face, not only on hover: it must never be hidden.
 */
export function RowCard({ title }: { title: TitleCardData }) {
  const { years, reasons, byline } = cardFacts(title);
  const backdrop = backdropUrl(title.backdropKey);
  return (
    <Link
      href={`/title/${title.id}`}
      className="group/card relative z-0 block aspect-video overflow-hidden rounded-md bg-surface-raised shadow-[var(--shadow-md)] outline-none transition duration-300 hover:z-20 hover:delay-150 focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-accent sm:hover:scale-[1.18] sm:hover:shadow-[0_14px_40px_rgb(0_0_0/0.6)] sm:focus-visible:scale-[1.18]"
    >
      <Image
        src={backdrop ?? posterUrl(title.posterKey)}
        alt=""
        fill
        sizes="(max-width: 640px) 60vw, (max-width: 1024px) 30vw, 20vw"
        className={`object-cover ${backdrop ? "" : "object-[center_20%]"}`}
      />
      <div className="absolute left-1.5 top-1.5 flex gap-1">
        {title.yearStart >= 2026 && <PosterTag>New</PosterTag>}
        {title.oscarWin && <PosterTag title={title.oscarWin}>🏆 Oscar</PosterTag>}
        {isShortFilm(title) && <PosterTag title={`${title.runtime} minutes`}>Short</PosterTag>}
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/95 via-black/60 to-transparent px-2.5 pb-2 pt-8">
        <h3 className="line-clamp-2 font-display text-[0.95rem] font-extrabold leading-tight text-white drop-shadow-md sm:text-base">{title.title}</h3>
        {title.representationHandling && <p className="mt-0.5 truncate text-[0.7rem] font-semibold text-gold">{reasons[0]}</p>}
        {/* The hover details, Netflix's preview card in a sentence. */}
        <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-300 group-hover/card:grid-rows-[1fr] group-hover/card:delay-150 group-focus-visible/card:grid-rows-[1fr]">
          <div className="overflow-hidden">
            <p className="mt-0.5 truncate text-[0.68rem] font-medium text-white/80">
              {years}
              {byline && ` · ${byline}`}
            </p>
            {!title.representationHandling && reasons.length > 0 && (
              <p className="truncate text-[0.68rem] font-semibold text-accent">{reasons.join(" · ")}</p>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

/**
 * Netflix's Top 10 shape for the Core Canon's ten: a big outlined numeral beside the poster.
 * The numbers follow the collection's curated order - a reading order, not a ranking.
 */
export function NumberedCard({ title, n }: { title: TitleCardData; n: number }) {
  return (
    <Link
      href={`/title/${title.id}`}
      aria-label={`${n}. ${title.title} (${title.yearStart})`}
      className="group/card flex items-end outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span
        aria-hidden
        className="-mr-[0.12em] select-none font-display text-[clamp(6rem,11vw,11rem)] font-black leading-[0.8] tracking-[-0.06em] text-bg [-webkit-text-stroke:3px_var(--muted)] [paint-order:stroke]"
      >
        {n}
      </span>
      <div className="relative aspect-2/3 w-[55%] shrink-0 overflow-hidden rounded-md shadow-[var(--shadow-lg)] transition duration-300 group-hover/card:scale-[1.05] group-hover/card:delay-150">
        <Image src={posterUrl(title.posterKey)} alt="" fill sizes="(max-width: 640px) 30vw, 12vw" className="object-cover" />
      </div>
    </Link>
  );
}
