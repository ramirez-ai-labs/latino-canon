import type { Env } from "./bindings.js";

const TMDB_IMG = "https://image.tmdb.org/t/p/w500";
// Backdrops fill the width of a desktop hero, so a larger size than posters. w1280 is
// TMDB's largest fixed width below "original" (often 4K, several MB).
const TMDB_BACKDROP_IMG = "https://image.tmdb.org/t/p/w1280";

/**
 * Copy the poster into R2 so the app serves it from our origin (no hot-linking, no
 * egress cost). Returns the R2 key, which goes into titles.poster_key.
 */
export async function cachePoster(env: Env, titleId: string, posterPath: string): Promise<void> {
  const key = `posters/${titleId}.jpg`;
  const existing = await env.POSTERS.head(key);
  if (existing) return;

  const res = await fetch(`${TMDB_IMG}${posterPath}`);
  if (!res.ok || !res.body) throw new Error(`poster fetch ${res.status}`);
  await env.POSTERS.put(key, res.body, { httpMetadata: { contentType: "image/jpeg" } });

  await env.DB.prepare("UPDATE titles SET poster_key = ? WHERE id = ?").bind(key, titleId).run();
}

/**
 * Same as cachePoster, for the backdrop: `backdrops/<id>.jpg` in the same bucket, key in
 * titles.backdrop_key. A title TMDB has no backdrop for gets an empty key, which means
 * "checked, none" (NULL means not checked yet), so the backfill doesn't ask again.
 * Returns whether an image was stored.
 */
export async function cacheBackdrop(env: Env, titleId: string, backdropPath: string | null): Promise<boolean> {
  if (!backdropPath) {
    await env.DB.prepare("UPDATE titles SET backdrop_key = '' WHERE id = ?").bind(titleId).run();
    return false;
  }
  const key = `backdrops/${titleId}.jpg`;
  if (!(await env.POSTERS.head(key))) {
    const res = await fetch(`${TMDB_BACKDROP_IMG}${backdropPath}`);
    if (!res.ok || !res.body) throw new Error(`backdrop fetch ${res.status}`);
    await env.POSTERS.put(key, res.body, { httpMetadata: { contentType: "image/jpeg" } });
  }
  await env.DB.prepare("UPDATE titles SET backdrop_key = ? WHERE id = ?").bind(key, titleId).run();
  return true;
}
