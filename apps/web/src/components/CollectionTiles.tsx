import Link from "next/link";
import type { Collection } from "@latino-canon/core";

/** The collections as a grid of links: on the home page and on /collections. */
export function CollectionTiles({ collections }: { collections: Pick<Collection, "slug" | "title" | "description">[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {collections.map((c) => (
        <li key={c.slug}>
          <Link
            href={`/collections/${c.slug}`}
            className="block h-full rounded-xl border border-border bg-surface-raised p-5 transition-colors hover:border-accent/60"
          >
            <span className="font-semibold text-text">{c.title} →</span>
            <span className="mt-1 block text-sm text-muted">{c.description}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
