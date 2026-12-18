import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { browseTitles, smartCollectionHits } from "./browse.js";

/**
 * Regression for a live bug: browseByPopularity picked its top-N-by-popularity window
 * with no visibility gate, then hydrateCards filtered that fixed window down afterward -
 * so a page that should have been full silently came back short, and
 * apps/web/catalog's `results.length > PER_PAGE` pagination check broke ("only 50
 * titles, no next page" even with plenty more qualifying titles left). The gate has to
 * run inside this query, before LIMIT, not just downstream in hydrateCards.
 */
beforeAll(async () => {
  const statements = [];
  for (let i = 0; i < 5; i++) {
    const id = `tagged-${i}`;
    statements.push(
      env.DB.prepare(
        `INSERT INTO titles (id, kind, title, year_start, popularity) VALUES (?1, 'film', ?1, 2020, ?2)`,
      ).bind(id, 100 - i),
      env.DB.prepare(
        `INSERT INTO title_tags (title_id, tag_id, confidence, source)
         SELECT ?1, id, 1.0, 'seed' FROM tags WHERE kind = 'inclusion_type' AND slug = 'led_by'`,
      ).bind(id),
    );
  }
  // Higher popularity than every tagged title, but never classified - the exact shape
  // of the titles PR #56 found live.
  for (let i = 0; i < 3; i++) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO titles (id, kind, title, year_start, popularity) VALUES (?1, 'film', ?1, 2020, ?2)`,
      ).bind(`untagged-${i}`, 1000 - i),
    );
  }
  await env.DB.batch(statements);
});

describe("browseTitles", () => {
  it("fills the requested limit with qualifying titles even when higher-popularity ones are ungated", async () => {
    const hits = await browseTitles(env, {}, 5, 0);
    expect(hits).toHaveLength(5);
    expect(hits.every((h) => h.titleId.startsWith("tagged-"))).toBe(true);
  });

  it("never returns an ungated title regardless of its popularity rank", async () => {
    const hits = await browseTitles(env, {}, 20, 0);
    expect(hits.some((h) => h.titleId.startsWith("untagged-"))).toBe(false);
  });
});

describe("browseTitles sort orders", () => {
  // Ids sort a < b < c; popularity, year and added date each order them differently, and
  // the tie pair (sort-b, sort-c) shares every value but the id.
  beforeAll(async () => {
    const rows: [string, string, number, number, string][] = [
      ["sort-a", "Zama", 50, 2017, "2026-01-01 00:00:00"],
      ["sort-b", "amores perros", 10, 2000, "2026-03-01 00:00:00"],
      ["sort-c", "Bacurau", 10, 2000, "2026-03-01 00:00:00"],
    ];
    await env.DB.batch(
      rows.flatMap(([id, title, popularity, year, createdAt]) => [
        env.DB.prepare(
          `INSERT INTO titles (id, kind, title, year_start, popularity, created_at) VALUES (?1, 'film', ?2, ?3, ?4, ?5)`,
        ).bind(id, title, year, popularity, createdAt),
        env.DB.prepare(
          `INSERT INTO title_tags (title_id, tag_id, confidence, source)
           SELECT ?1, id, 1.0, 'seed' FROM tags WHERE kind = 'inclusion_type' AND slug = 'led_by'`,
        ).bind(id),
      ]),
    );
  });

  const order = async (sort: "popular" | "added" | "year" | "title") =>
    (await browseTitles(env, { yearFrom: 2000, yearTo: 2017 }, 10, 0, sort)).map((h) => h.titleId);

  it("orders by popularity, then id for ties", async () => {
    expect(await order("popular")).toEqual(["sort-a", "sort-b", "sort-c"]);
  });

  it("orders newest-added first", async () => {
    expect(await order("added")).toEqual(["sort-b", "sort-c", "sort-a"]);
  });

  it("orders by release year, newest first", async () => {
    expect(await order("year")).toEqual(["sort-a", "sort-b", "sort-c"]);
  });

  it("orders A-Z by title, ignoring case", async () => {
    expect(await order("title")).toEqual(["sort-b", "sort-c", "sort-a"]);
  });
});

/**
 * Found 2026-12-18: smart collections listed by TMDB popularity, so Border Stories always
 * opened on Desperado (a model's borderlands tag) ahead of El Norte (an editor's), and held
 * titles on 0.2-confidence model tags the site never shows.
 */
describe("smartCollectionHits", () => {
  const theme = (id: string, confidence: number, source: string) =>
    env.DB.prepare(
      `INSERT INTO title_tags (title_id, tag_id, confidence, source)
       SELECT ?1, id, ?2, ?3 FROM tags WHERE kind = 'theme' AND slug = 'borderlands'`,
    ).bind(id, confidence, source);

  beforeAll(async () => {
    const rows = [
      ["border-popular", 900, 1.0, "model"],
      ["border-editor", 1, 1.0, "editor"],
      ["border-weak", 800, 0.2, "model"],
      ["border-a", 50, 0.9, "model"],
      ["border-b", 40, 0.9, "model"],
    ] as const;
    await env.DB.batch(
      rows.flatMap(([id, popularity, confidence, source]) => [
        env.DB.prepare(`INSERT INTO titles (id, kind, title, year_start, popularity) VALUES (?1, 'film', ?1, 2020, ?2)`).bind(id, popularity),
        env.DB.prepare(
          `INSERT INTO title_tags (title_id, tag_id, confidence, source)
           SELECT ?1, id, 1.0, 'seed' FROM tags WHERE kind = 'inclusion_type' AND slug = 'led_by'`,
        ).bind(id),
        theme(id, confidence, source),
      ]),
    );
  });

  it("puts an editor's pick first, whatever its popularity", async () => {
    const hits = await smartCollectionHits(env, { theme: "borderlands" }, 10, 20_000);
    expect(hits[0]?.titleId).toBe("border-editor");
  });

  it("leaves out a model tag below the display threshold", async () => {
    const ids = (await smartCollectionHits(env, { theme: "borderlands" }, 10, 20_000)).map((h) => h.titleId);
    expect(ids).not.toContain("border-weak");
    expect(ids).toEqual(expect.arrayContaining(["border-popular", "border-a", "border-b"]));
  });

  it("keeps a day's order stable and rotates the rest across days", async () => {
    const order = async (day: number) => (await smartCollectionHits(env, { theme: "borderlands" }, 10, day)).map((h) => h.titleId);
    expect(await order(20_000)).toEqual(await order(20_000));
    const orders = new Set<string>();
    for (let day = 20_000; day < 20_010; day++) orders.add((await order(day)).slice(1).join(","));
    expect(orders.size).toBeGreaterThan(1);
  });
});
