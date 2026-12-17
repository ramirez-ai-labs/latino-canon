import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium leading-normal",
  {
    variants: {
      variant: {
        default: "bg-surface-raised text-muted",
        inclusion: "bg-accent-muted text-accent",
        // Colors come from inclusionTone() in className, not from the variant.
        confetti: "",
        theme: "bg-cyan-muted text-accent-cyan",
        contextual: "bg-gold/15 text-gold",
        solid: "bg-accent text-bg font-semibold",
        oscar: "bg-gold text-bg font-semibold",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

/**
 * Papel Picado's confetti (2026-12-17): each inclusion type gets its own color, so a
 * title's reasons for being in the canon read at a glance. Six types, four colors: the
 * creative-control pair (directed, produced) never shares a color with the two "who's on
 * screen / whose story" types.
 */
const INCLUSION_TONES: Record<string, string> = {
  led_by: "bg-accent/15 text-accent",
  created_by: "bg-rosa/15 text-rosa",
  about_community: "bg-turquesa/15 text-turquesa",
  breakthrough: "bg-lima/15 text-lima",
  starring: "bg-rosa/15 text-rosa",
  produced_by: "bg-lima/15 text-lima",
};

/** Classes for an inclusion-type badge; unknown types fall back to the accent. */
export function inclusionTone(slug: string): string {
  return INCLUSION_TONES[slug] ?? "bg-accent/15 text-accent";
}

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
