import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck } from "lucide-react";
import { splitCitations, type BlurbSource, type Tag, type Title } from "@latino-canon/core";
import { posterUrl } from "@/lib/api";
import { sourceLink } from "@/lib/source-links";
import { ActorChip, type Actor } from "./actors";

/**
 * One real title's note, split claim by claim, each beside the source it cites - the
 * same check the fact-checking AI runs, made visible. Reads the live title, so the note
 * and sources shown are the ones on its title page, not a mock-up.
 */

type Claim = { text: string; sources: BlurbSource[] };

/** "A [s1]. B [d0][d1] and C [a1]." -> [A: s1], [B: d0, d1], [and C: a1]. */
export function claimsOf(text: string, sources: BlurbSource[]): Claim[] {
  const claims: Claim[] = [];
  let cur: Claim = { text: "", sources: [] };
  for (const part of splitCitations(text)) {
    if ("text" in part) {
      if (cur.sources.length > 0) {
        claims.push(cur);
        cur = { text: "", sources: [] };
      }
      cur.text += part.text;
    } else {
      const s = sources.find((x) => x.id === part.cite);
      if (s) cur.sources.push(s);
    }
  }
  if (cur.text.trim() || cur.sources.length) claims.push(cur);
  return claims
    .map((c) => ({ ...c, text: c.text.trim().replace(/^[.,;]\s*/, "") }))
    .filter((c) => c.text.length > 0);
}

const SOURCE_KIND: Record<string, string> = {
  synopsis: "Plot summary",
  credit: "Director credit",
  award: "Awards record",
};

/** Who put a tag on the title: an editor's list, an editor, or the AI with how sure it was. */
function tagOrigin(t: Tag): { actor: Actor; label: string } {
  if (t.source === "model") return { actor: "ai", label: `AI · ${Math.round(t.confidence * 100)}% sure` };
  return { actor: "person", label: t.source === "editor" ? "Editor" : "Editor's list" };
}

export function NoteCheck({ title }: { title: Title }) {
  const blurb = title.blurb;
  if (!blurb) return null;
  const claims = claimsOf(blurb.text, blurb.sources);
  const tags = title.tags.filter((t) => t.kind === "inclusion_type");

  return (
    <div className="grid gap-6 lg:grid-cols-[11rem_1fr]">
      <Link href={`/title/${title.id}`} className="group hidden lg:block">
        <Image
          src={posterUrl(title.posterKey)}
          alt={`${title.title} poster`}
          width={176}
          height={264}
          className="rounded-md shadow-[var(--shadow-md)] transition group-hover:opacity-90"
        />
        <p className="mt-2 font-display font-bold">
          {title.title} <span className="font-sans text-sm font-normal text-muted">({title.yearStart})</span>
        </p>
      </Link>

      <div className="space-y-6">
        <div className="rounded-lg border border-border bg-surface p-5">
          <ActorChip actor="ai">Written by AI</ActorChip>
          <p className="mt-3 font-display text-xl leading-relaxed">
            {claims.map((c, i) => (
              <span key={i}>
                <mark className="rounded bg-accent/10 px-0.5 text-text">{c.text}</mark>
                <sup className="ml-0.5 font-sans text-xs font-bold text-accent">{i + 1}</sup>{" "}
              </span>
            ))}
          </p>
        </div>

        <div>
          <div className="mb-3 flex items-center gap-2">
            <ActorChip actor="ai">Fact-checked</ActorChip>
            <span className="text-sm text-muted">Each claim, next to the source it has to match:</span>
          </div>
          <ol className="space-y-3">
            {claims.map((c, i) => (
              <li key={i} className="grid items-center gap-2 md:grid-cols-[1fr_auto_1.2fr]">
                <p className="flex gap-2 rounded-md bg-accent/5 p-3 text-[0.95rem]">
                  <span className="font-bold text-accent">{i + 1}</span>
                  {c.text}
                </p>
                <ArrowRight className="hidden size-5 text-text/30 md:block" aria-hidden />
                <div className="space-y-2">
                  {c.sources.map((s) => {
                    const link = sourceLink(s, title);
                    return (
                      <div key={s.id} className="rounded-md border border-data/40 bg-data/5 p-3 text-sm">
                        <p className="mb-1 flex flex-wrap items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.12em] text-data">
                          <BadgeCheck className="size-3.5" aria-hidden />
                          {SOURCE_KIND[s.kind] ?? s.kind}
                          {link && (
                            <a href={link.href} target="_blank" rel="noopener noreferrer" className="normal-case tracking-normal underline">
                              {link.label}
                            </a>
                          )}
                        </p>
                        <p className="text-text/85">{s.text ?? s.quote ?? s.ref}</p>
                      </div>
                    );
                  })}
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-text/80">
            A note is published only when every claim matches its source. If one doesn&apos;t, the note waits for a
            person.
          </p>
        </div>

        {tags.length > 0 && (
          <div>
            <h3 className="mb-2 font-semibold">Why it&apos;s in the canon - and who said so</h3>
            <ul className="flex flex-wrap gap-2">
              {tags.map((t) => {
                const o = tagOrigin(t);
                return (
                  <li key={t.slug} className="flex items-center gap-2 rounded-full border border-border bg-surface py-1 pl-3 pr-1.5 text-sm">
                    <span className="font-semibold">{t.label}</span>
                    <ActorChip actor={o.actor}>{o.label}</ActorChip>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
