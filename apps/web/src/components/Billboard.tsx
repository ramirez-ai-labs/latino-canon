import { Info, MonitorPlay } from "lucide-react";
import Link from "next/link";
import {
  INCLUSION_TYPE_LABELS,
  isShortFilm,
  ledByLabel,
  MODEL_TAG_DISPLAY_THRESHOLD,
  primaryCreativeLead,
  stripCitations,
  watchState,
  type InclusionType,
  type Title,
} from "@latino-canon/core";
import { Backdrop } from "@/components/Backdrop";
import { formatCountries } from "@/lib/countries";

/**
 * The home page's featured title in Netflix's billboard shape (2026-12-17): full-bleed art
 * under a transparent header, the title large at the left, a few lines of description, a
 * white primary button and a grey one, and a tab on the right edge where Netflix puts the
 * maturity rating - here, why the title is in the canon. The description is the title's
 * approved, sourced blurb, so the marketing slot says nothing the sources don't.
 * Rendered only for a title with a cached backdrop and an approved blurb (pickFeatured).
 */
export function Billboard({ title, backdrop }: { title: Title; backdrop: string }) {
  const lead = primaryCreativeLead(title.credits);
  const country = formatCountries(title.country).primary;
  const watch = watchState(title);
  const kindLabel = isShortFilm(title) ? "Short film" : title.kind === "film" ? "Film" : title.kind === "series" ? "Series" : "Special";
  const meta = [
    `${title.yearStart}${title.yearEnd ? `–${title.yearEnd}` : ""}`,
    lead ? `${lead.role === "director" ? "Directed by" : "Created by"} ${lead.person.name}` : null,
    country,
  ].filter(Boolean);
  const inclusion = title.tags.find((t) => t.kind === "inclusion_type" && t.confidence >= MODEL_TAG_DISPLAY_THRESHOLD);
  const tab = title.representationHandling
    ? null
    : inclusion
      ? inclusion.slug === "led_by"
        ? ledByLabel(lead?.person.gender ?? null)
        : INCLUSION_TYPE_LABELS[inclusion.slug as InclusionType]
      : null;

  return (
    <section
      aria-labelledby="billboard-title"
      // Netflix's billboard is 16:9 of the viewport width; capped so a tall window still
      // shows the first row, and floored so a phone has room for the text.
      className="relative isolate flex h-[56.25vw] max-h-[86vh] min-h-[520px] items-end pb-12 sm:pb-[calc(7vw+3rem)]"
    >
      <Backdrop src={backdrop} variant="billboard" className="-top-40 h-[calc(100%+10rem)]" />
      <div className="w-full px-[4vw] sm:w-[48%] lg:w-[40%]">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-text/85">
          <span className="font-display text-lg font-black tracking-normal text-accent">LC</span>
          {kindLabel} · Core Canon
        </p>
        <h2 id="billboard-title" className="mt-2 text-balance font-display text-[clamp(2.4rem,5.2vw,5rem)] font-black leading-[0.95] tracking-tight drop-shadow-[0_2px_8px_rgb(0_0_0/0.45)]">
          {title.title}
        </h2>
        <p className="mt-3 text-sm font-semibold text-text/85">{meta.join(" · ")}</p>
        {title.blurb?.approved && (
          <p className="mt-3 line-clamp-3 text-[clamp(0.95rem,1.2vw,1.2rem)] leading-snug text-text/90 drop-shadow-[0_1px_4px_rgb(0_0_0/0.45)]">
            {stripCitations(title.blurb.text)}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          {watch.kind === "link" && (
            <a
              href={watch.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-md bg-white px-6 py-2.5 text-base font-bold text-black transition-colors hover:bg-white/75"
            >
              <MonitorPlay className="size-5" aria-hidden />
              Where to watch
              <span className="sr-only"> (opens TMDB in a new tab)</span>
            </a>
          )}
          <Link
            href={`/title/${title.id}`}
            className={`inline-flex items-center gap-2 rounded-md px-6 py-2.5 text-base font-bold transition-colors ${
              watch.kind === "link" ? "bg-[rgb(109_109_110/0.7)] text-white hover:bg-[rgb(109_109_110/0.45)]" : "bg-white text-black hover:bg-white/75"
            }`}
          >
            <Info className="size-5" aria-hidden />
            More info
          </Link>
        </div>
      </div>
      {tab && (
        <p className="absolute bottom-[calc(7vw+4rem)] right-0 hidden border-l-[3px] border-accent bg-bg/50 py-1.5 pl-3 pr-[4vw] text-sm font-medium text-text sm:block">
          {tab}
        </p>
      )}
    </section>
  );
}
