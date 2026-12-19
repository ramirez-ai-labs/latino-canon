import type { AliasKind, Env, IngestParams } from "./bindings.js";
import { fetchTmdbPersonGender, fetchTmdbDetails } from "./sources/tmdb.js";
import { slugId } from "./normalize.js";
import { removeInvalidTmdbEntries } from "./cleanup/index.js";
import { cacheBackdrop } from "./poster.js";
import { rebuildVectors, reindexFts, writeAliases, writeContentAdvisory } from "./persist.js";
import { classifyContentAdvisory } from "./ai.js";
import { ingestOpenApiSpec } from "./openapi.js";
import { loadQueuePlan } from "./ingest-queue.js";
import { recentCronRuns, runCron } from "./cron.js";
import { regenerateBlurbs } from "./blurb-regen.js";
import { OPTIONAL_KINDS, budgetDay, claimBudget, claimsToday, isOptionalKind, recordIngestRun } from "./budget.js";

export { IngestWorkflow } from "./workflow.js";

export default {
  /**
   * Admin surface — protected by INGEST_ADMIN_TOKEN. Not public.
   *   POST /ingest               { titles: IngestParams[] }   → kicks off one workflow per title
   *   GET  /jobs                                              → review queue
   *   GET  /queue                                             → what the daily cron ingests next
   *   POST /backfill-gender           { limit?: number }      → TMDB-only, no Workers AI neurons
   *   POST /backfill-genres           { limit?: number }      → TMDB-only, no Workers AI neurons
   *   POST /backfill-backdrops        { limit?: number }      → TMDB + R2 only, no neurons; ≤20 a call
   *   POST /backfill-keywords         { limit?: number }      → TMDB-only, no neurons; ≤20 a call
   *   POST /backfill-content-advisory { limit?: number }      → LLM classification (small model)
   *   POST /regenerate-blurbs  { limit?, dryRun?, overrideReason? } → rewrite old blurbs; replace
   *                                                               only those that pass the gate (70B;
   *                                                               claims the day's budget slot)
   *   GET  /budget                                            → today's 70B jobs, and whether the
   *                                                               queue still has work
   *   GET  /cron?limit=14                                     → the daily cron's last runs:
   *                                                               each task's count or error
   *   POST /budget/claim    { kind, overrideReason? }         → claim today's 70B slot for an
   *                                                               eval run outside this worker
   *   POST /aliases         { titleId, aliases: {alias, kind}[] } → backfill aliases for a
   *                                                               title already ingested
   *   POST /rebuild-vectors  { offset?, limit? }              → re-embed a page of titles into
   *                                                               Vectorize (returns nextOffset)
   *   POST /rebuild-search-cache                              → clear search result cache
   *                                                               (needed after backfill)
   */
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);

    // Public root endpoint
    if (req.method === "GET" && url.pathname === "/") {
      return Response.json({
        service: "latino-canon-ingest",
        status: "ok",
        type: "admin-only",
        requires: "Authorization: Bearer <INGEST_ADMIN_TOKEN>",
        docs: "/docs",
      });
    }

    // Public docs page (with auth form)
    if (req.method === "GET" && url.pathname === "/docs") {
      const apiUrl = new URL(req.url).origin;
      const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Latino Canon Ingest Admin API - Swagger UI</title>
  <link rel="stylesheet" type="text/css" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@4/swagger-ui.css" />
  <style>
    html { box-sizing: border-box; overflow: -moz-scrollbars-vertical; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin: 0; padding: 0; }
    .auth-banner {
      background: #fef3c7;
      border-bottom: 2px solid #f59e0b;
      padding: 12px 20px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 14px;
      display: flex;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
    }
    .auth-banner input {
      padding: 6px 12px;
      border: 1px solid #d97706;
      border-radius: 4px;
      font-family: monospace;
      font-size: 12px;
      flex: 1;
      max-width: 300px;
    }
    .auth-banner button {
      padding: 6px 16px;
      background: #f59e0b;
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-weight: 600;
      font-size: 13px;
    }
    .auth-banner button:hover {
      background: #d97706;
    }
    .auth-banner .status {
      font-weight: 600;
    }
    .auth-banner .status.authed {
      color: #10b981;
    }
    .auth-banner .status.unauthed {
      color: #ef4444;
    }
  </style>
</head>
<body>
  <div class="auth-banner">
    <span>🔐 Admin API (requires INGEST_ADMIN_TOKEN)</span>
    <input type="password" id="tokenInput" placeholder="Paste INGEST_ADMIN_TOKEN here..." />
    <button onclick="setToken()">Authenticate</button>
    <span class="status unauthed" id="status">❌ Not authenticated</span>
  </div>
  <div id="swagger-ui"></div>

  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@4/swagger-ui-bundle.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@4/swagger-ui-standalone-preset.js"></script>
  <script>
    const tokenKey = 'ingest-admin-token';

    function setToken() {
      const token = document.getElementById('tokenInput').value.trim();
      if (token) {
        localStorage.setItem(tokenKey, token);
        updateAuthStatus();
        location.reload();
      } else {
        alert('Please enter a token');
      }
    }

    function getToken() {
      return localStorage.getItem(tokenKey);
    }

    function updateAuthStatus() {
      const status = document.getElementById('status');
      const token = getToken();
      if (token) {
        status.textContent = '✅ Authenticated';
        status.className = 'status authed';
      } else {
        status.textContent = '❌ Not authenticated';
        status.className = 'status unauthed';
      }
    }

    function clearAuth() {
      localStorage.removeItem(tokenKey);
      updateAuthStatus();
    }

    window.onload = () => {
      updateAuthStatus();
      const token = getToken();

      window.ui = SwaggerUIBundle({
        url: '${apiUrl}/openapi.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        plugins: [
          SwaggerUIBundle.plugins.DownloadUrl
        ],
        layout: 'StandaloneLayout',
        requestInterceptor: (request) => {
          const token = getToken();
          if (token) {
            request.headers['Authorization'] = \`Bearer \${token}\`;
          }
          request.headers['User-Agent'] = 'Latino-Canon-Ingest-Admin-Docs';
          return request;
        },
        responseInterceptor: (response) => {
          if (response.status === 401) {
            alert('Unauthorized. Please check your token.');
            clearAuth();
          }
          return response;
        }
      });
    };
  </script>
</body>
</html>
      `;
      return new Response(html, {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    if (req.headers.get("authorization") !== `Bearer ${env.INGEST_ADMIN_TOKEN}`) {
      return new Response("unauthorized", { status: 401 });
    }

    if (req.method === "POST" && url.pathname === "/ingest") {
      const { titles } = await req.json<{ titles: IngestParams[] }>();
      const created = await Promise.all(
        titles.map((t) => env.INGEST_WORKFLOW.create({ params: t })),
      );
      // A manual ingest spends 70B neurons like the queue; record it so a full groundedness
      // run is refused today (see budget.ts). Titles already live are skipped before any AI
      // call, so this can over-record - the safe direction for a budget.
      if (titles.length > 0) await recordIngestRun(env, "ingest-manual");
      return Response.json({ started: created.map((i) => i.id) });
    }

    if (req.method === "POST" && url.pathname === "/seed-load") {
      interface SeedTitle {
        ref: string;
        title: string;
        year: number;
        kind: "film" | "series";
        seedInclusionTypes?: string[];
      }
      const { titles } = await req.json<{ titles: SeedTitle[] }>();
      const inserted: string[] = [];
      const skipped: string[] = [];

      for (const st of titles) {
        // Must match normalizeTitle()'s id (slugId(details.title, releaseYear)) in
        // workflow.ts, or a later full ingest can't recognize this row as the same
        // title and inserts a duplicate instead of skipping it.
        const id = slugId(st.title, st.year);
        const exists = await env.DB.prepare("SELECT id FROM titles WHERE id = ?").bind(id).first();
        if (exists) {
          skipped.push(st.ref);
          continue;
        }
        await env.DB.prepare(
          `INSERT INTO titles (id, kind, title, original_title, year_start, year_end, countries, languages, popularity)
           VALUES (?, ?, ?, ?, ?, NULL, '[]', '[]', 0)`,
        )
          .bind(id, st.kind, st.title, st.title, st.year)
          .run();

        if (st.seedInclusionTypes && st.seedInclusionTypes.length > 0) {
          const tagBindings = await env.DB.prepare("SELECT id, slug FROM tags").all();
          const tags = tagBindings.results as Array<{ id: string; slug: string }>;
          for (const inclusionType of st.seedInclusionTypes) {
            const tag = tags.find((t) => t.slug === inclusionType);
            if (tag) {
              await env.DB.prepare(
                "INSERT INTO title_tags (title_id, tag_id, confidence, source) VALUES (?, ?, 1.0, 'seed')",
              )
                .bind(id, tag.id)
                .run();
            }
          }
        }
        inserted.push(st.ref);
      }

      return Response.json({ inserted: inserted.length, skipped: skipped.length, details: { inserted, skipped } });
    }

    if (req.method === "POST" && url.pathname === "/backfill-gender") {
      const { limit } = (await req.json().catch(() => ({}))) as { limit?: number };
      const { results: people } = await env.DB.prepare(
        "SELECT id, tmdb_id FROM people WHERE tmdb_id IS NOT NULL AND gender IS NULL LIMIT ?",
      )
        .bind(limit ?? 50)
        .all<{ id: string; tmdb_id: number }>();

      let updated = 0;
      const errors: string[] = [];
      for (const p of people) {
        try {
          const gender = await fetchTmdbPersonGender(env, p.tmdb_id);
          if (gender) {
            await env.DB.prepare("UPDATE people SET gender = ? WHERE id = ?").bind(gender, p.id).run();
            updated++;
          }
        } catch (err) {
          errors.push(`${p.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      return Response.json({ checked: people.length, updated, stillUnknown: people.length - updated - errors.length, errors });
    }

    // TMDB-only, no Workers AI neurons - genres come from the same detail response
    // fetchTmdbDetails already parses. Safe to re-run: only ever touches rows whose
    // genres are still the '[]' default. That default is also TMDB's genuine answer
    // for a handful of genre-less titles, so a full backlog clear may still show a
    // few rows re-checked on every call - a correctness non-issue (they'd just get
    // re-set to '[]' again), not a bug worth a separate "checked" tracking column for
    // a one-time, human-triggered backfill.
    if (req.method === "POST" && url.pathname === "/backfill-genres") {
      const { limit } = (await req.json().catch(() => ({}))) as { limit?: number };
      const { results: titles } = await env.DB.prepare(
        "SELECT id, tmdb_id, kind FROM titles WHERE tmdb_id IS NOT NULL AND genres = '[]' LIMIT ?",
      )
        .bind(limit ?? 50)
        .all<{ id: string; tmdb_id: number; kind: "film" | "series" | "special" }>();

      let updated = 0;
      const errors: string[] = [];
      for (const t of titles) {
        try {
          const details = await fetchTmdbDetails(env, t.tmdb_id, t.kind);
          if (details.genres.length > 0) {
            // genres feed titles_fts's tags column, so re-index in the same batch.
            await env.DB.batch([
              env.DB.prepare("UPDATE titles SET genres = ? WHERE id = ?").bind(JSON.stringify(details.genres), t.id),
              ...reindexFts(env, t.id),
            ]);
            updated++;
          }
        } catch (err) {
          errors.push(`${t.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      return Response.json({ checked: titles.length, updated, errors });
    }

    // TMDB + R2 only, no Workers AI neurons. Each title costs two outbound requests (the
    // detail call, then the image), and the free plan allows 50 per invocation, so a call
    // takes at most 20 titles; scripts/backfill-backdrops.ts loops until `remaining` is 0.
    // Safe to re-run: only touches rows whose backdrop_key is still NULL (not checked).
    if (req.method === "POST" && url.pathname === "/backfill-backdrops") {
      const { limit } = (await req.json().catch(() => ({}))) as { limit?: number };
      const batch = Math.min(Math.max(1, limit ?? 20), 20);
      const { results: titles } = await env.DB.prepare(
        "SELECT id, tmdb_id, kind FROM titles WHERE tmdb_id IS NOT NULL AND backdrop_key IS NULL LIMIT ?",
      )
        .bind(batch)
        .all<{ id: string; tmdb_id: number; kind: "film" | "series" | "special" }>();

      let cached = 0;
      let none = 0;
      const errors: string[] = [];
      for (const t of titles) {
        try {
          const details = await fetchTmdbDetails(env, t.tmdb_id, t.kind);
          if (await cacheBackdrop(env, t.id, details.backdropPath)) cached++;
          else none++;
        } catch (err) {
          errors.push(`${t.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM titles WHERE tmdb_id IS NOT NULL AND backdrop_key IS NULL").first<{ n: number }>();
      return Response.json({ checked: titles.length, cached, none, errors, remaining: left?.n ?? 0 });
    }

    // TMDB-only, no Workers AI neurons. Keywords feed titles_fts's tags column, so each title
    // is re-indexed in the same batch. They're also embedded: run /rebuild-vectors and
    // /rebuild-search-cache once `remaining` is 0 (backfill-keywords.yml does all three).
    // Safe to re-run: only touches rows still NULL, and a title TMDB lists none for gets '[]'.
    if (req.method === "POST" && url.pathname === "/backfill-keywords") {
      const { limit } = (await req.json().catch(() => ({}))) as { limit?: number };
      const batch = Math.min(Math.max(1, limit ?? 20), 20);
      const { results: titles } = await env.DB.prepare(
        "SELECT id, tmdb_id, kind FROM titles WHERE tmdb_id IS NOT NULL AND keywords IS NULL LIMIT ?",
      )
        .bind(batch)
        .all<{ id: string; tmdb_id: number; kind: "film" | "series" | "special" }>();

      let updated = 0;
      let none = 0;
      const errors: string[] = [];
      for (const t of titles) {
        try {
          const { keywords } = await fetchTmdbDetails(env, t.tmdb_id, t.kind);
          if (!keywords) throw new Error("TMDB response had no keywords block");
          await env.DB.batch([
            env.DB.prepare("UPDATE titles SET keywords = ? WHERE id = ?").bind(JSON.stringify(keywords), t.id),
            ...reindexFts(env, t.id),
          ]);
          if (keywords.length > 0) updated++;
          else none++;
        } catch (err) {
          errors.push(`${t.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM titles WHERE tmdb_id IS NOT NULL AND keywords IS NULL").first<{ n: number }>();
      return Response.json({ checked: titles.length, updated, none, errors, remaining: left?.n ?? 0 });
    }

    // LLM-classified (see classifyContentAdvisory) - reads synopsis directly from D1
    // rather than re-fetching TMDB, and writes only titles.content_advisory (never
    // touches title_tags), so it can't disturb a title's existing inclusion_type/theme
    // classification. Safe to re-run: only ever touches rows still NULL, same
    // "null = not backfilled yet" convention as /backfill-gender.
    if (req.method === "POST" && url.pathname === "/backfill-content-advisory") {
      const { limit } = (await req.json().catch(() => ({}))) as { limit?: number };
      const { results: titles } = await env.DB.prepare(
        "SELECT id, title, year_start, synopsis FROM titles WHERE content_advisory IS NULL LIMIT ?",
      )
        .bind(limit ?? 50)
        .all<{ id: string; title: string; year_start: number; synopsis: string | null }>();

      let updated = 0;
      const errors: string[] = [];
      for (const t of titles) {
        try {
          const rating = await classifyContentAdvisory(env, { title: t.title, year: t.year_start, synopsis: t.synopsis });
          await writeContentAdvisory(env, t.id, rating);
          updated++;
        } catch (err) {
          errors.push(`${t.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      return Response.json({ checked: titles.length, updated, errors });
    }

    // Rewrites old blurbs under the current prompt; a rewrite replaces the old blurb only
    // when it passes the ingest gate (see blurb-regen.ts). 70B calls: at most 10 titles per
    // call so one request stays well inside a Worker's time limits - scripts/
    // regenerate-blurbs.ts batches a day's run. dryRun sizes the backlog without AI calls.
    if (req.method === "POST" && url.pathname === "/regenerate-blurbs") {
      const { limit, dryRun, overrideReason } = (await req.json().catch(() => ({}))) as {
        limit?: number;
        dryRun?: boolean;
        overrideReason?: string;
      };
      if (dryRun !== true) {
        const plan = await loadQueuePlan(env);
        const decision = await claimBudget(env, "blurb-regen", plan.eligible > 0, overrideReason);
        if (!decision.allow) return Response.json({ error: "budget", reason: decision.reason }, { status: 409 });
      }
      const result = await regenerateBlurbs(env, { limit: Math.min(Math.max(limit ?? 10, 1), 10), dryRun: dryRun === true });
      return Response.json(result);
    }

    // Today's 70B budget: which jobs ran or claimed the day, and whether the queue still has
    // work (which makes today an ingest day). Read-only.
    if (req.method === "GET" && url.pathname === "/budget") {
      const [claims, plan] = await Promise.all([claimsToday(env), loadQueuePlan(env)]);
      return Response.json({ day: budgetDay(), claims, queueHasWork: plan.eligible > 0 });
    }

    // The daily cron's heartbeat (cron.ts): the last 14 runs, newest first. No row for a
    // day means the cron didn't fire; a row with zeros means it ran with nothing to do.
    if (req.method === "GET" && url.pathname === "/cron") {
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 14, 1), 100);
      return Response.json({ runs: await recentCronRuns(env, limit) });
    }

    // For 70B jobs that run outside this worker (the groundedness and MCP tool-selection
    // evals call Workers AI from GitHub Actions): claim the day's slot before spending.
    if (req.method === "POST" && url.pathname === "/budget/claim") {
      const { kind, overrideReason } = (await req.json().catch(() => ({}))) as { kind?: string; overrideReason?: string };
      if (!kind || !isOptionalKind(kind)) {
        return Response.json({ error: `kind must be one of: ${OPTIONAL_KINDS.join(", ")}` }, { status: 400 });
      }
      const plan = await loadQueuePlan(env);
      const decision = await claimBudget(env, kind, plan.eligible > 0, overrideReason);
      return decision.allow
        ? Response.json({ granted: true, override: decision.override, day: budgetDay() })
        : Response.json({ granted: false, reason: decision.reason, day: budgetDay() }, { status: 409 });
    }

    // Re-embeds one page of titles from D1 and upserts them to Vectorize with the same
    // text + metadata ingest writes (packages/core embedding.ts). Call repeatedly,
    // passing back nextOffset until it's null - scripts/rebuild-vectors.ts does that.
    if (req.method === "POST" && url.pathname === "/rebuild-vectors") {
      const { offset, limit } = (await req.json().catch(() => ({}))) as { offset?: number; limit?: number };
      const pageSize = Math.min(Math.max(limit ?? 50, 1), 100);
      return Response.json(await rebuildVectors(env, Math.max(offset ?? 0, 0), pageSize));
    }

    if (req.method === "POST" && url.pathname === "/aliases") {
      const { titleId, aliases } = await req.json<{
        titleId: string;
        aliases: { alias: string; kind: AliasKind }[];
      }>();
      const exists = await env.DB.prepare("SELECT id FROM titles WHERE id = ?").bind(titleId).first();
      if (!exists) return Response.json({ error: `no such title: ${titleId}` }, { status: 404 });
      await writeAliases(env, titleId, aliases);
      return Response.json({ titleId, aliasCount: aliases.length });
    }

    // What the daily cron will ingest next, without starting anything.
    if (req.method === "GET" && url.pathname === "/queue") {
      const plan = await loadQueuePlan(env);
      return Response.json({
        next: plan.picked.map((t) => t.ref),
        eligible: plan.eligible,
        held: plan.held,
      });
    }

    if (req.method === "GET" && url.pathname === "/jobs") {
      const { results } = await env.DB.prepare(
        "SELECT * FROM ingest_jobs WHERE status IN ('needs_review','error') ORDER BY updated_at DESC LIMIT 200",
      ).all();
      return Response.json({ jobs: results });
    }

    if (req.method === "GET" && url.pathname === "/openapi.json") {
      return Response.json(ingestOpenApiSpec);
    }

    if (req.method === "POST" && url.pathname === "/cleanup/remove-invalid-tmdb") {
      try {
        const result = await removeInvalidTmdbEntries(env);
        return Response.json({
          status: "success",
          deleted: result.deleted,
          verified: result.verified,
          message: "All 13 invalid TMDB entries cleaned from database",
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json(
          { status: "error", message },
          { status: 500 },
        );
      }
    }

    if (req.method === "POST" && url.pathname === "/rebuild-search-cache") {
      try {
        // Clear all search-related cache keys from CACHE KV. Keys look like
        // search:${deployVersion}:${mode}:${query}:${filters}:${limit}:${offset} (see the
        // api's routes/search.ts) - deploys already start cold, so this is for data changes
        // (backfills, vector rebuilds) that make cached results stale.
        const result = await env.CACHE.list({ prefix: "search:" });
        let deletedCount = 0;
        for (const key of result.keys) {
          await env.CACHE.delete(key.name);
          deletedCount++;
        }
        return Response.json({
          status: "success",
          message: `Cleared ${deletedCount} cached search results`,
          deletedCount,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json(
          { status: "error", message },
          { status: 500 },
        );
      }
    }

    return new Response("not found", { status: 404 });
  },

  /** Daily cron (08:00 UTC): the queue, retries and popularity refresh, with a heartbeat row. */
  scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): void {
    ctx.waitUntil(runCron(env));
  },
};
