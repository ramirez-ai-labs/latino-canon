/**
 * Cache a TMDB backdrop in R2 for every title that hasn't been checked yet. TMDB and R2
 * only - no Workers AI neurons. The endpoint takes at most 20 titles a call (the free
 * plan's 50 outbound requests, two per title), so this loops until nothing is left.
 * Safe to re-run: only touches titles whose backdrop_key is still NULL.
 *
 *   pnpm --filter @latino-canon/ingest backfill:backdrops
 *
 * Requires INGEST_URL and INGEST_ADMIN_TOKEN in the environment.
 */
export {}; // module scope - keeps this script's top-level consts from colliding with sibling scripts'

const token = process.env.INGEST_ADMIN_TOKEN ?? "dev-only-change-me";
const url = process.env.INGEST_URL ?? "http://localhost:8788";

interface Batch {
  checked: number;
  cached: number;
  none: number;
  errors: string[];
  remaining: number;
}

async function backfillBackdrops(): Promise<void> {
  const totals = { cached: 0, none: 0, errors: [] as string[] };
  for (;;) {
    const res = await fetch(`${url}/backfill-backdrops`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ limit: 20 }),
    });
    if (!res.ok) throw new Error(`backfill-backdrops request failed: ${res.status} ${await res.text()}`);
    const batch = (await res.json()) as Batch;
    totals.cached += batch.cached;
    totals.none += batch.none;
    totals.errors.push(...batch.errors);
    console.log(`checked ${batch.checked}: ${batch.cached} cached, ${batch.none} without a backdrop, ${batch.errors.length} errors; ${batch.remaining} left`);
    // Errored titles stay NULL and would come back in every batch: stop when a batch
    // makes no progress, and report them.
    if (batch.remaining === 0 || batch.cached + batch.none === 0) break;
  }
  console.log(`Done: ${totals.cached} cached, ${totals.none} without a backdrop.`);
  if (totals.errors.length) {
    console.log(`Errors (these titles stay unchecked):\n${totals.errors.join("\n")}`);
    process.exitCode = 1;
  }
}

backfillBackdrops().catch((e) => {
  console.error(e);
  process.exit(1);
});
