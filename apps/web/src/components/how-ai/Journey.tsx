import { Database, Eye, PenLine, Search, ShieldCheck, Tags, UserCheck } from "lucide-react";
import { ACTOR, ActorChip, type Actor } from "./actors";
import { cn } from "@/lib/utils";

/**
 * A title's path from idea to search result, with who does each step. The order matches
 * the ingest pipeline (apps/ingest: seed -> TMDB/OMDb -> classify -> blurb -> judge ->
 * review queue) and the search worker. If a step is added or moved there, move it here.
 */
const STEPS: { actor: Actor; Icon: typeof Database; title: string; body: string }[] = [
  {
    actor: "person",
    Icon: UserCheck,
    title: "An editor picks the title",
    body: "Checks every director, writer and producer credit against a published inclusion policy.",
  },
  {
    actor: "data",
    Icon: Database,
    title: "The facts come in",
    body: "Synopsis, credits and poster from The Movie Database; award counts from OMDb.",
  },
  {
    actor: "ai",
    Icon: Tags,
    title: "AI suggests why it belongs",
    body: "Latino-directed, about the community… A tag it isn't sure of is never shown.",
  },
  {
    actor: "ai",
    Icon: PenLine,
    title: "AI writes the note",
    body: "“Why it matters”, built only from those facts, with a source for every claim.",
  },
  {
    actor: "ai",
    Icon: ShieldCheck,
    title: "A second AI fact-checks it",
    body: "Every claim must match its source, or the note is held back.",
  },
  {
    actor: "person",
    Icon: Eye,
    title: "A person reviews what's held",
    body: "Rewrites the note so every claim is backed, then approves it.",
  },
  {
    actor: "ai",
    Icon: Search,
    title: "You find it",
    body: "Search reads what you mean, in English or Spanish, not just the words.",
  },
];

export function Journey() {
  const count = (a: Actor) => STEPS.filter((s) => s.actor === a).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <ActorChip actor="ai">AI · {count("ai")} steps</ActorChip>
        <ActorChip actor="person">People · {count("person")} steps</ActorChip>
        <ActorChip actor="data">Public data · {count("data")} step</ActorChip>
      </div>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {STEPS.map((s, i) => {
          const a = ACTOR[s.actor];
          return (
            <li
              key={s.title}
              className={cn("relative flex flex-col gap-2 rounded-lg border-2 bg-surface p-4", a.ring)}
            >
              <div className="flex items-center justify-between">
                <span className={cn("flex size-10 items-center justify-center rounded-full", a.fill, a.text)}>
                  <s.Icon className="size-5" aria-hidden />
                </span>
                <span className="font-display text-2xl font-black text-text/20">{i + 1}</span>
              </div>
              <span className={cn("text-[0.65rem] font-bold uppercase tracking-[0.14em]", a.text)}>{a.label}</span>
              <h3 className="font-semibold leading-snug">{s.title}</h3>
              <p className="text-sm leading-relaxed text-text/75">{s.body}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
