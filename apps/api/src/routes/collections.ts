import { Hono } from "hono";
import type { SearchFilters } from "@latino-canon/core";
import type { Env } from "../bindings.js";
import { smartCollectionHits } from "../db/browse.js";
import { hydrateCards } from "../db/cards.js";

export const collectionsRoute = new Hono<{ Bindings: Env }>();

/** GET /collections — the launch shelf (Core Canon, Border Stories, ...). */
collectionsRoute.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, slug, title, description, kind FROM collections ORDER BY rowid",
  ).all();
  return c.json({ collections: results });
});

// Found live 2026-12-17: the home page renders four collections on every view, and card
// hydration for them was most of the 5M rows a day that took the site down. A collection
// changes only when a title is ingested or an editor edits it, so each isolate keeps one
// for a few minutes - the same memo as /titles/facets, with no KV write. Keyed by deployed
// version so a deploy never serves the previous build's cards.
const COLLECTION_TTL_MS = 5 * 60 * 1000;
const collectionMemo = new Map<string, { at: number; body: unknown }>();

/**
 * GET /collections/:slug — resolve items. `curated` reads collection_items;
 * `smart` runs its stored SearchFilters through the browse path.
 */
collectionsRoute.get("/:slug", async (c) => {
  const slug = c.req.param("slug");
  // The UTC day is in the key: smart collections rotate daily (smartCollectionHits).
  const day = Math.floor(Date.now() / 86_400_000);
  const memoKey = `${c.env.CF_VERSION_METADATA?.id ?? "local"}:${day}:${slug}`;
  const memo = collectionMemo.get(memoKey);
  if (memo && Date.now() - memo.at < COLLECTION_TTL_MS) return c.json(memo.body);

  const col = await c.env.DB.prepare(
    "SELECT id, slug, title, description, kind, smart_query FROM collections WHERE slug = ?",
  )
    .bind(slug)
    .first<{ id: string; slug: string; title: string; description: string; kind: string; smart_query: string | null }>();
  if (!col) return c.json({ error: "not found" }, 404);

  let hits;
  if (col.kind === "smart" && col.smart_query) {
    hits = await smartCollectionHits(c.env, JSON.parse(col.smart_query) as SearchFilters, 48, day);
  } else {
    const { results } = await c.env.DB.prepare(
      "SELECT title_id AS titleId, (100 - ord) AS score FROM collection_items WHERE collection_id = ? ORDER BY ord",
    )
      .bind(col.id)
      .all<{ titleId: string; score: number }>();
    hits = results;
  }

  const body = {
    id: col.id,
    slug: col.slug,
    title: col.title,
    description: col.description,
    kind: col.kind,
    items: await hydrateCards(c.env, hits),
  };
  // Only real slugs reach here (a miss returned 404 above), so the map stays as small as
  // the collections table.
  // Yesterday's (or the last deploy's) entries can't be read again: drop them.
  const prefix = memoKey.slice(0, memoKey.lastIndexOf(":") + 1);
  for (const key of collectionMemo.keys()) if (!key.startsWith(prefix)) collectionMemo.delete(key);
  collectionMemo.set(memoKey, { at: Date.now(), body });
  return c.json(body);
});
