import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Title } from "@latino-canon/core";
import type { Env } from "./bindings.js";
import {
  persistTitle,
  rebuildVectors,
  recordBlurbVerdict,
  setJob,
  writeAliases,
  writeBlurb,
  writeContentAdvisory,
  writeTags,
} from "./persist.js";

/**
 * titles.tmdb_id is UNIQUE, so each fixture id gets its own tmdbId (the same id always
 * maps to the same one, so an upsert of a title keeps it). A shared default of 1 only
 * worked while vitest-pool-workers rolled storage back after every test; since 0.22
 * (vitest 4) storage is isolated per file, and the second title inserted collided.
 */
function fixtureTmdbId(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 1_000_000_007;
  return 1_000_000 + h;
}

function makeTitle(overrides: Partial<Title> = {}): Title {
  const id = overrides.id ?? "test-title-2020";
  return {
    id,
    tmdbId: fixtureTmdbId(id),
    imdbId: "tt0000001",
    kind: "film",
    title: "Test Title",
    originalTitle: "Test Title",
    yearStart: 2020,
    yearEnd: null,
    country: ["US"],
    language: ["en"],
    synopsis: "A test synopsis.",
    posterKey: null,
    backdropKey: null,
    popularity: 5,
    runtime: 100,
    credits: [],
    tags: [],
    blurb: null,
    representationHandling: null,
    contextNotes: [],
    oscarWin: null,
    genres: [],
    keywords: null,
    contentAdvisory: null,
    watch: null,
    ...overrides,
  };
}

// Fresh, migrated D1 per test file (see src/test/apply-migrations.ts) - not per test,
// so each test uses its own title id to avoid cross-test collisions within a file.

describe("persistTitle", () => {
  it("inserts a new title row", async () => {
    await persistTitle(env, makeTitle({ id: "persist-insert-2020" }));
    const row = await env.DB.prepare("SELECT * FROM titles WHERE id = ?").bind("persist-insert-2020").first();
    expect(row?.title).toBe("Test Title");
    expect(row?.popularity).toBe(5);
  });

  it("re-persisting the same id updates synopsis/popularity, not the original insert-only fields", async () => {
    await persistTitle(env, makeTitle({ id: "persist-upsert-2020" }));
    await persistTitle(env, makeTitle({ id: "persist-upsert-2020", synopsis: "Updated synopsis.", popularity: 9 }));
    const row = await env.DB.prepare("SELECT * FROM titles WHERE id = ?").bind("persist-upsert-2020").first();
    expect(row?.synopsis).toBe("Updated synopsis.");
    expect(row?.popularity).toBe(9);
  });

  it("replaces credits on re-persist rather than accumulating duplicates", async () => {
    const person = (id: string, name: string) => ({
      id,
      tmdbId: null,
      name,
      knownForDepartment: null,
      gender: null,
    });
    await persistTitle(
      env,
      makeTitle({
        id: "persist-credits-2020",
        credits: [{ person: person("p1", "First Director"), role: "director", character: null, order: 0 }],
      }),
    );
    await persistTitle(
      env,
      makeTitle({
        id: "persist-credits-2020",
        credits: [{ person: person("p2", "Second Director"), role: "director", character: null, order: 0 }],
      }),
    );
    const { results } = await env.DB.prepare("SELECT person_id FROM credits WHERE title_id = ?")
      .bind("persist-credits-2020")
      .all();
    expect(results).toHaveLength(1);
    expect(results[0]?.person_id).toBe("p2");
  });

  it("writes the where-to-watch flags, and a re-persist that didn't check them keeps the last answer", async () => {
    const checkedAt = "2026-10-15T08:00:00.000Z";
    await persistTitle(env, makeTitle({ id: "persist-watch-2020", watch: { us: false, anywhere: true, checkedAt } }));
    // A later re-ingest whose TMDB response lacked watch/providers mustn't reset to "not checked".
    await persistTitle(env, makeTitle({ id: "persist-watch-2020", watch: null }));
    const row = await env.DB.prepare("SELECT watch_us, watch_anywhere, watch_checked_at FROM titles WHERE id = ?")
      .bind("persist-watch-2020")
      .first();
    expect(row).toEqual({ watch_us: 0, watch_anywhere: 1, watch_checked_at: checkedAt });
  });

  it("rebuilds the FTS index entry so the title becomes lexically searchable", async () => {
    await persistTitle(env, makeTitle({ id: "persist-fts-2020", title: "Zorro Unmistakable" }));
    const row = await env.DB.prepare("SELECT rowid FROM titles_fts WHERE titles_fts MATCH 'Zorro'").first();
    expect(row).not.toBeNull();
  });
});

describe("writeTags", () => {
  it("skips writing anything when neither seed nor model provides a valid inclusion type", async () => {
    await persistTitle(env, makeTitle({ id: "tags-skip-2020" }));
    await writeTags(env, "tags-skip-2020", {
      classification: { inclusionTypes: [], themes: [] },
      seedInclusionTypes: [],
    });
    const { results } = await env.DB.prepare("SELECT * FROM title_tags WHERE title_id = ?")
      .bind("tags-skip-2020")
      .all();
    expect(results).toHaveLength(0);
  });

  it("writes a seed-sourced inclusion type at full confidence", async () => {
    await persistTitle(env, makeTitle({ id: "tags-seed-2020" }));
    await writeTags(env, "tags-seed-2020", {
      classification: { inclusionTypes: [], themes: [] },
      seedInclusionTypes: ["led_by"],
    });
    const row = await env.DB.prepare(
      `SELECT tt.confidence, tt.source FROM title_tags tt
       JOIN tags g ON g.id = tt.tag_id WHERE tt.title_id = ? AND g.slug = 'led_by'`,
    )
      .bind("tags-seed-2020")
      .first<{ confidence: number; source: string }>();
    expect(row).toEqual({ confidence: 1, source: "seed" });
  });

  it("writes a model-sourced inclusion type at its own confidence", async () => {
    await persistTitle(env, makeTitle({ id: "tags-model-2020" }));
    await writeTags(env, "tags-model-2020", {
      classification: { inclusionTypes: [{ type: "starring", confidence: 0.75 }], themes: [] },
      seedInclusionTypes: [],
    });
    const row = await env.DB.prepare(
      `SELECT tt.confidence, tt.source FROM title_tags tt
       JOIN tags g ON g.id = tt.tag_id WHERE tt.title_id = ? AND g.slug = 'starring'`,
    )
      .bind("tags-model-2020")
      .first<{ confidence: number; source: string }>();
    expect(row).toEqual({ confidence: 0.75, source: "model" });
  });

  it("precedence: a later model classification never downgrades an existing seed tag", async () => {
    // This is the entire point of writeTags's ON CONFLICT guard - editor > seed >
    // model, enforced by precedence, not write order. A re-ingest (e.g. a metadata
    // fix unrelated to classification) must not let the model overwrite a trusted
    // seed call just because it ran again.
    await persistTitle(env, makeTitle({ id: "tags-precedence-2020" }));
    await writeTags(env, "tags-precedence-2020", {
      classification: { inclusionTypes: [], themes: [] },
      seedInclusionTypes: ["led_by"],
    });
    await writeTags(env, "tags-precedence-2020", {
      classification: { inclusionTypes: [{ type: "led_by", confidence: 0.3 }], themes: [] },
      seedInclusionTypes: [],
    });
    const row = await env.DB.prepare(
      `SELECT tt.confidence, tt.source FROM title_tags tt
       JOIN tags g ON g.id = tt.tag_id WHERE tt.title_id = ? AND g.slug = 'led_by'`,
    )
      .bind("tags-precedence-2020")
      .first<{ confidence: number; source: string }>();
    expect(row).toEqual({ confidence: 1, source: "seed" });
  });
});

describe("writeBlurb", () => {
  const blurb = (text: string) => ({
    result: { text, claims: [] },
    sources: [],
    model: "test-model",
  });

  it("a new blurb starts unapproved", async () => {
    await persistTitle(env, makeTitle({ id: "blurb-new-2020" }));
    await writeBlurb(env, "blurb-new-2020", blurb("Original text that is long enough to pass validation."));
    const row = await env.DB.prepare("SELECT approved FROM blurbs WHERE title_id = ?")
      .bind("blurb-new-2020")
      .first<{ approved: number }>();
    expect(row?.approved).toBe(0);
  });

  it("regression test for #138: re-writing identical text/sources preserves an existing approval", async () => {
    await persistTitle(env, makeTitle({ id: "blurb-preserve-2020" }));
    const text = "Approved text that is long enough to pass validation checks.";
    await writeBlurb(env, "blurb-preserve-2020", blurb(text));
    await env.DB.prepare("UPDATE blurbs SET approved = 1 WHERE title_id = ?").bind("blurb-preserve-2020").run();

    // Re-ingest with byte-for-byte identical text/sources (e.g. an unrelated
    // metadata fix that re-runs the same blurb generation).
    await writeBlurb(env, "blurb-preserve-2020", blurb(text));

    const row = await env.DB.prepare("SELECT approved FROM blurbs WHERE title_id = ?")
      .bind("blurb-preserve-2020")
      .first<{ approved: number }>();
    expect(row?.approved).toBe(1);
  });

  it("re-writing genuinely different text resets approval", async () => {
    await persistTitle(env, makeTitle({ id: "blurb-reset-2020" }));
    await writeBlurb(
      env,
      "blurb-reset-2020",
      blurb("Original approved text that is long enough to pass validation."),
    );
    await env.DB.prepare("UPDATE blurbs SET approved = 1 WHERE title_id = ?").bind("blurb-reset-2020").run();

    await writeBlurb(
      env,
      "blurb-reset-2020",
      blurb("A genuinely different regenerated blurb text, long enough too."),
    );

    const row = await env.DB.prepare("SELECT approved FROM blurbs WHERE title_id = ?")
      .bind("blurb-reset-2020")
      .first<{ approved: number }>();
    expect(row?.approved).toBe(0);
  });
});

describe("writeBlurb source format", () => {
  const text = "A gardener works for wealthy landowners in East L.A. [s1]. It is directed by Chris Weitz [d0].";
  const legacySources = [
    { kind: "synopsis" as const, ref: "blurb-format-2020", quote: null },
    { kind: "credit" as const, ref: "Chris Weitz", quote: null },
  ];
  const newSources = [
    { kind: "synopsis" as const, ref: "blurb-format-2020", quote: null, id: "s1", text: "A gardener in East L.A." },
    { kind: "credit" as const, ref: "Chris Weitz", quote: null, id: "d0", text: "Directed by Chris Weitz." },
  ];

  it("stores each source's id and text", async () => {
    await persistTitle(env, makeTitle({ id: "blurb-format-2020" }));
    await writeBlurb(env, "blurb-format-2020", { result: { text, claims: [] }, sources: newSources, model: "m" });
    const row = await env.DB.prepare("SELECT sources FROM blurbs WHERE title_id = ?").bind("blurb-format-2020").first<{ sources: string }>();
    expect(JSON.parse(row!.sources)).toEqual(newSources);
  });

  it("re-ingesting the same blurb in the new source format keeps an existing approval", async () => {
    // Its own title: the test above already gave blurb-format-2020 a blurb, and storage is
    // shared across a file's tests since vitest-pool-workers 0.22.
    await persistTitle(env, makeTitle({ id: "blurb-format-legacy-2020", tmdbId: 77 }));
    await env.DB.prepare(
      "INSERT INTO blurbs (title_id, text, sources, model, approved) VALUES (?1, ?2, ?3, 'm', 1)",
    )
      .bind("blurb-format-legacy-2020", text, JSON.stringify(legacySources))
      .run();
    await writeBlurb(env, "blurb-format-legacy-2020", { result: { text, claims: [] }, sources: newSources, model: "m" });
    const row = await env.DB.prepare("SELECT approved FROM blurbs WHERE title_id = ?")
      .bind("blurb-format-legacy-2020")
      .first<{ approved: number }>();
    expect(row?.approved).toBe(1);
  });
});

describe("recordBlurbVerdict", () => {
  const text = "Test Title (2020) is directed by Ana Díaz [d0]. It won 2 awards [a1].";
  const blurb = (t: string) => ({ result: { text: t, claims: [] }, sources: [], model: "m" });
  type Row = { approved: number; approved_by: string | null; groundedness: number | null; judge_version: number | null };
  const read = (id: string) =>
    env.DB.prepare("SELECT approved, approved_by, groundedness, judge_version FROM blurbs WHERE title_id = ?")
      .bind(id)
      .first<Row>();

  it("a passing verdict approves the blurb and marks the judge as approver", async () => {
    await persistTitle(env, makeTitle({ id: "verdict-pass-2020", tmdbId: 101 }));
    await writeBlurb(env, "verdict-pass-2020", blurb(text));
    await recordBlurbVerdict(env, "verdict-pass-2020", text, { score: 1, judgeVersion: 3, pass: true });
    expect(await read("verdict-pass-2020")).toEqual({ approved: 1, approved_by: "judge", groundedness: 1, judge_version: 3 });
  });

  it("a failing verdict records the score and leaves the blurb for an editor", async () => {
    await persistTitle(env, makeTitle({ id: "verdict-fail-2020", tmdbId: 102 }));
    await writeBlurb(env, "verdict-fail-2020", blurb(text));
    await recordBlurbVerdict(env, "verdict-fail-2020", text, { score: 0.5, judgeVersion: 3, pass: false });
    expect(await read("verdict-fail-2020")).toEqual({ approved: 0, approved_by: null, groundedness: 0.5, judge_version: 3 });
  });

  it("a failing verdict never revokes an editor's approval", async () => {
    await persistTitle(env, makeTitle({ id: "verdict-editor-2020", tmdbId: 103 }));
    await writeBlurb(env, "verdict-editor-2020", blurb(text));
    await env.DB.prepare("UPDATE blurbs SET approved = 1 WHERE title_id = ?").bind("verdict-editor-2020").run();
    await recordBlurbVerdict(env, "verdict-editor-2020", text, { score: 0.5, judgeVersion: 3, pass: false });
    expect(await read("verdict-editor-2020")).toMatchObject({ approved: 1, approved_by: null });
  });

  it("a verdict on text that has since been rewritten changes nothing", async () => {
    await persistTitle(env, makeTitle({ id: "verdict-stale-2020", tmdbId: 104 }));
    await writeBlurb(env, "verdict-stale-2020", blurb("A newer blurb text that replaced the one the judge read."));
    await recordBlurbVerdict(env, "verdict-stale-2020", text, { score: 1, judgeVersion: 3, pass: true });
    expect(await read("verdict-stale-2020")).toEqual({ approved: 0, approved_by: null, groundedness: null, judge_version: null });
  });

  it("re-ingesting different text drops the old verdict with the approval", async () => {
    await persistTitle(env, makeTitle({ id: "verdict-reset-2020", tmdbId: 105 }));
    await writeBlurb(env, "verdict-reset-2020", blurb(text));
    await recordBlurbVerdict(env, "verdict-reset-2020", text, { score: 1, judgeVersion: 3, pass: true });
    await writeBlurb(env, "verdict-reset-2020", blurb("A regenerated blurb with different text, long enough too."));
    expect(await read("verdict-reset-2020")).toEqual({ approved: 0, approved_by: null, groundedness: null, judge_version: null });
  });

  it("stamps judged_at with the verdict, and a text change clears it", async () => {
    await persistTitle(env, makeTitle({ id: "verdict-when-2020", tmdbId: 107 }));
    await writeBlurb(env, "verdict-when-2020", blurb(text));
    await recordBlurbVerdict(env, "verdict-when-2020", text, { score: 1, judgeVersion: 3, pass: true });
    const judged = await env.DB.prepare("SELECT judged_at FROM blurbs WHERE title_id = ?").bind("verdict-when-2020").first<{ judged_at: string | null }>();
    expect(judged?.judged_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    await writeBlurb(env, "verdict-when-2020", blurb("A regenerated blurb with different text, long enough too."));
    const reset = await env.DB.prepare("SELECT judged_at FROM blurbs WHERE title_id = ?").bind("verdict-when-2020").first<{ judged_at: string | null }>();
    expect(reset?.judged_at).toBeNull();
  });

  it("re-ingesting the same text keeps the verdict and the judge's approval", async () => {
    await persistTitle(env, makeTitle({ id: "verdict-keep-2020", tmdbId: 106 }));
    await writeBlurb(env, "verdict-keep-2020", blurb(text));
    await recordBlurbVerdict(env, "verdict-keep-2020", text, { score: 1, judgeVersion: 3, pass: true });
    await writeBlurb(env, "verdict-keep-2020", blurb(text));
    expect(await read("verdict-keep-2020")).toEqual({ approved: 1, approved_by: "judge", groundedness: 1, judge_version: 3 });
  });
});

describe("writeAliases", () => {
  it("indexes an alias into titles_fts so it becomes lexically searchable", async () => {
    await persistTitle(env, makeTitle({ id: "alias-index-2020", title: "Original Title Here" }));
    await writeAliases(env, "alias-index-2020", [{ alias: "Totally Different Name", kind: "translation" }]);

    const row = await env.DB.prepare(
      "SELECT rowid FROM titles_fts WHERE titles_fts MATCH 'Totally'",
    ).first();
    expect(row).not.toBeNull();
  });

  it("stores the alias row with its kind", async () => {
    await persistTitle(env, makeTitle({ id: "alias-kind-2020" }));
    await writeAliases(env, "alias-kind-2020", [{ alias: "A Common Misspelling", kind: "misspelling" }]);

    const row = await env.DB.prepare("SELECT alias, kind FROM title_aliases WHERE title_id = ?")
      .bind("alias-kind-2020")
      .first<{ alias: string; kind: string }>();
    expect(row).toEqual({ alias: "A Common Misspelling", kind: "misspelling" });
  });

  it("overwrites rather than appends - re-running with a shorter list drops the old aliases from title_aliases", async () => {
    await persistTitle(env, makeTitle({ id: "alias-overwrite-2020" }));
    await writeAliases(env, "alias-overwrite-2020", [
      { alias: "First Alias", kind: "alt_title" },
      { alias: "Second Alias", kind: "nickname" },
    ]);
    await writeAliases(env, "alias-overwrite-2020", [{ alias: "Second Alias", kind: "nickname" }]);

    const { results } = await env.DB.prepare("SELECT alias FROM title_aliases WHERE title_id = ?")
      .bind("alias-overwrite-2020")
      .all<{ alias: string }>();
    expect(results.map((r) => r.alias)).toEqual(["Second Alias"]);
  });

  it("a later persistTitle re-index doesn't clobber aliases written separately", async () => {
    // Regression case: persistTitle's own FTS rebuild reads aliases live from
    // title_aliases (not from the in-memory Title, which has no alias field) - an
    // unrelated metadata re-ingest must not silently drop a title's aliases.
    await persistTitle(env, makeTitle({ id: "alias-survives-reingest-2020" }));
    await writeAliases(env, "alias-survives-reingest-2020", [{ alias: "Surviving Alias", kind: "translation" }]);
    await persistTitle(env, makeTitle({ id: "alias-survives-reingest-2020", synopsis: "Updated synopsis." }));

    const row = await env.DB.prepare(
      "SELECT rowid FROM titles_fts WHERE titles_fts MATCH 'Surviving'",
    ).first();
    expect(row).not.toBeNull();
  });
});

describe("setJob", () => {
  it("stores the params JSON passed at creation", async () => {
    const params = { ref: "Test (2020)", title: "Test", year: 2020, kind: "film" as const };
    await setJob(env, "job-params-1", params.ref, "resolve", "running", null, params);
    const row = await env.DB.prepare("SELECT params FROM ingest_jobs WHERE id = ?")
      .bind("job-params-1")
      .first<{ params: string }>();
    expect(JSON.parse(row!.params)).toEqual(params);
  });

  it("preserves stored params across later status updates that don't pass params", async () => {
    const params = { ref: "Test (2020)", title: "Test", year: 2020, kind: "film" as const };
    await setJob(env, "job-params-2", params.ref, "resolve", "running", null, params);
    // Every later call in a real workflow run omits params - only "register job" sets it.
    await setJob(env, "job-params-2", params.ref, "classify", "running");
    await setJob(env, "job-params-2", params.ref, "review", "done");

    const row = await env.DB.prepare("SELECT params, stage, status FROM ingest_jobs WHERE id = ?")
      .bind("job-params-2")
      .first<{ params: string; stage: string; status: string }>();
    expect(JSON.parse(row!.params)).toEqual(params);
    expect(row!.stage).toBe("review");
    expect(row!.status).toBe("done");
  });

  it("a job with no stored params (pre-migration row) reads back as null, not a JSON error", async () => {
    await setJob(env, "job-no-params", "Test (2020)", "resolve", "error", "boom");
    const row = await env.DB.prepare("SELECT params FROM ingest_jobs WHERE id = ?")
      .bind("job-no-params")
      .first<{ params: string | null }>();
    expect(row?.params).toBeNull();
  });
});

describe("writeContentAdvisory", () => {
  it("writes the rating to titles.content_advisory", async () => {
    await persistTitle(env, makeTitle({ id: "advisory-general-2020" }));
    await writeContentAdvisory(env, "advisory-general-2020", "general");
    const row = await env.DB.prepare("SELECT content_advisory FROM titles WHERE id = ?")
      .bind("advisory-general-2020")
      .first<{ content_advisory: string }>();
    expect(row?.content_advisory).toBe("general");
  });

  it("unconditionally overwrites a previous rating on re-classification", async () => {
    await persistTitle(env, makeTitle({ id: "advisory-flip-2020" }));
    await writeContentAdvisory(env, "advisory-flip-2020", "general");
    await writeContentAdvisory(env, "advisory-flip-2020", "mature");
    const row = await env.DB.prepare("SELECT content_advisory FROM titles WHERE id = ?")
      .bind("advisory-flip-2020")
      .first<{ content_advisory: string }>();
    expect(row?.content_advisory).toBe("mature");
  });

  it("never touches title_tags - a scalar column write, not a tag upsert", async () => {
    await persistTitle(env, makeTitle({ id: "advisory-no-tags-2020" }));
    await writeContentAdvisory(env, "advisory-no-tags-2020", "general");
    const { results } = await env.DB.prepare("SELECT * FROM title_tags WHERE title_id = ?")
      .bind("advisory-no-tags-2020")
      .all();
    expect(results).toEqual([]);
  });
});

// titles_fts regressions (migration 0022): the old contentless table kept a title's
// previous text searchable after every re-write, and never filled the tags column.
const ftsRowCount = async (id: string) =>
  (await env.DB.prepare("SELECT COUNT(*) AS n FROM titles_fts WHERE rowid = (SELECT rowid FROM titles WHERE id = ?)")
    .bind(id)
    .first<{ n: number }>())?.n;
const ftsMatches = async (id: string, match: string) =>
  Boolean(
    await env.DB.prepare(
      "SELECT 1 FROM titles_fts WHERE titles_fts MATCH ?2 AND rowid = (SELECT rowid FROM titles WHERE id = ?1)",
    )
      .bind(id, match)
      .first(),
  );

describe("titles_fts index integrity", () => {
  it("a re-persist replaces the old synopsis instead of keeping it searchable", async () => {
    await persistTitle(env, makeTitle({ id: "fts-stale-2020", synopsis: "A story about dogs." }));
    await persistTitle(env, makeTitle({ id: "fts-stale-2020", synopsis: "A story about cats." }));
    expect(await ftsMatches("fts-stale-2020", "cats")).toBe(true);
    expect(await ftsMatches("fts-stale-2020", "dogs")).toBe(false);
    expect(await ftsRowCount("fts-stale-2020")).toBe(1);
  });

  it("writeAliases keeps exactly one index row per title", async () => {
    await persistTitle(env, makeTitle({ id: "fts-alias-dup-2020" }));
    await writeAliases(env, "fts-alias-dup-2020", [{ alias: "Old Alias", kind: "alt_title" }]);
    await writeAliases(env, "fts-alias-dup-2020", [{ alias: "New Alias", kind: "alt_title" }]);
    expect(await ftsRowCount("fts-alias-dup-2020")).toBe(1);
    expect(await ftsMatches("fts-alias-dup-2020", "old")).toBe(false);
  });

  it("indexes genres and confident tag labels, but not a low-confidence model theme", async () => {
    await persistTitle(env, makeTitle({ id: "fts-tags-2020", genres: ["Animation", "Family"] }));
    await writeTags(env, "fts-tags-2020", {
      classification: {
        inclusionTypes: [{ type: "led_by", confidence: 0.9 }],
        themes: [
          { theme: "music", confidence: 0.9 },
          { theme: "faith", confidence: 0.2 },
        ],
      },
      seedInclusionTypes: [],
    });
    expect(await ftsMatches("fts-tags-2020", "tags:animation")).toBe(true);
    expect(await ftsMatches("fts-tags-2020", "tags:music")).toBe(true);
    expect(await ftsMatches("fts-tags-2020", "tags:faith")).toBe(false);
  });

  it("indexes TMDB keywords, and a re-persist that didn't get them keeps the stored list", async () => {
    // Found live: nothing indexed for Blue Beetle said "superhero", so no query could match it.
    await persistTitle(env, makeTitle({ id: "fts-kw-2023", keywords: ["superhero", "alien technology"] }));
    expect(await ftsMatches("fts-kw-2023", "tags:superhero")).toBe(true);
    await persistTitle(env, makeTitle({ id: "fts-kw-2023", keywords: null }));
    expect(await ftsMatches("fts-kw-2023", "tags:superhero")).toBe(true);
    await persistTitle(env, makeTitle({ id: "fts-kw-2023", keywords: [] }));
    expect(await ftsMatches("fts-kw-2023", "tags:superhero")).toBe(false);
  });
});

describe("rebuildVectors", () => {
  function fakeEnv() {
    const embedded: string[][] = [];
    const upserted: { id: string; metadata: unknown }[] = [];
    const fake = {
      ...env,
      AI: {
        run: (_model: string, input: { text: string[] }) => {
          embedded.push(input.text);
          return Promise.resolve({ data: input.text.map(() => [0.1, 0.2]) });
        },
      },
      VECTORIZE: {
        upsert: (vectors: { id: string; metadata: unknown }[]) => {
          upserted.push(...vectors.map(({ id, metadata }) => ({ id, metadata })));
          return Promise.resolve({ mutationId: "m" });
        },
      },
    } as unknown as Env;
    return { fake, embedded, upserted };
  }

  it("writes the kind/decade metadata filter push-down depends on, with genres and only confident themes", async () => {
    await persistTitle(env, makeTitle({ id: "zz-rebuild-2014", yearStart: 2014, genres: ["Animation"], keywords: ["day of the dead"] }));
    await writeTags(env, "zz-rebuild-2014", {
      classification: {
        inclusionTypes: [{ type: "led_by", confidence: 0.9 }],
        themes: [
          { theme: "family", confidence: 0.9 },
          { theme: "faith", confidence: 0.2 },
        ],
      },
      seedInclusionTypes: [],
    });
    const total = (await env.DB.prepare("SELECT COUNT(*) AS n FROM titles").first<{ n: number }>())!.n;
    const { fake, embedded, upserted } = fakeEnv();

    // "zz-" sorts last, so it's the final row of the id-ordered catalog.
    const page = await rebuildVectors(fake, total - 1, 50);

    expect(page).toEqual({ embedded: 1, total, nextOffset: null });
    expect(upserted).toEqual([{ id: "zz-rebuild-2014", metadata: { kind: "film", decade: 2010 } }]);
    expect(embedded[0]![0]).toContain("Genres: Animation");
    expect(embedded[0]![0]).toContain("Themes: Family");
    expect(embedded[0]![0]).toContain("Keywords: day of the dead");
    expect(embedded[0]![0]).not.toContain("Faith");
  });

  it("pages with one embed call and one upsert per page", async () => {
    for (const [i, id] of ["page-a-2020", "page-b-2020", "page-c-2020"].entries()) {
      await persistTitle(env, makeTitle({ id, tmdbId: 9000 + i }));
    }
    const total = (await env.DB.prepare("SELECT COUNT(*) AS n FROM titles").first<{ n: number }>())!.n;
    const { fake, embedded, upserted } = fakeEnv();

    const first = await rebuildVectors(fake, 0, 2);
    expect(first).toEqual({ embedded: 2, total, nextOffset: 2 });
    expect(embedded).toHaveLength(1);
    expect(upserted).toHaveLength(2);

    const last = await rebuildVectors(fake, total - 1, 2);
    expect(last.nextOffset).toBeNull();
  });
});
