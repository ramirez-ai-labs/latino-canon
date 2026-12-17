import { Bot, Database, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Who does a step on /how-ai-works: a person, the AI, or data pulled from a public
 * source. One color each, used everywhere on the page, so "where is the AI?" can be
 * answered at a glance: ink is a person, the accent is AI, the data blue is a source.
 * Not gold for people: under Cartelera, gold and the accent were the same amber in the dark
 * theme. Papel Picado separates them, but ink keeps "person" neutral next to every accent.
 */
export type Actor = "person" | "ai" | "data";

export const ACTOR: Record<Actor, { label: string; text: string; ring: string; fill: string; Icon: typeof Bot }> = {
  person: { label: "Person", text: "text-text", ring: "border-text/50", fill: "bg-text/10", Icon: UserCheck },
  ai: { label: "AI", text: "text-accent", ring: "border-accent/50", fill: "bg-accent/10", Icon: Bot },
  data: { label: "Source data", text: "text-data", ring: "border-data/50", fill: "bg-data/10", Icon: Database },
};

export function ActorChip({ actor, children, className }: { actor: Actor; children?: React.ReactNode; className?: string }) {
  const a = ACTOR[actor];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.68rem] font-semibold uppercase tracking-[0.12em]",
        a.text,
        a.ring,
        a.fill,
        className,
      )}
    >
      <a.Icon className="size-3" aria-hidden />
      {children ?? a.label}
    </span>
  );
}
