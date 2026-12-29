import { describe, expect, it } from "vitest";
import {
  BOOST_PER_MATCH,
  countFacetMatches,
  isFillerQuery,
  relaxedFilterSets,
  rerankWithBoosts,
  supportedInferredFilters,
} from "./query-plan.js";

describe("isFillerQuery", () => {
  it("treats a bare 'a title' word as filler, in English and Spanish", () => {
    expect(isFillerQuery("films")).toBe(true);
    expect(isFillerQuery("movies")).toBe(true);
    expect(isFillerQuery("películas")).toBe(true);
    expect(isFillerQuery("the series")).toBe(true);
    expect(isFillerQuery("")).toBe(true);
  });

  it("keeps anything that names a plot, person, or title", () => {
    expect(isFillerQuery("films about family")).toBe(false);
    expect(isFillerQuery("Selena")).toBe(false);
    expect(isFillerQuery("kids")).toBe(false);
  });

  it("counts a word that only restates the query's genre as filler (found live: 'cartoons')", () => {
    expect(isFillerQuery("cartoons", "Animation")).toBe(true);
    expect(isFillerQuery("caricaturas", "Animation")).toBe(true);
    // The rewrite translates it (found live 2026-12-19).
    expect(isFillerQuery("caricatures", "Animation")).toBe(true);
    expect(isFillerQuery("películas de dibujos animados", "Animation")).toBe(true);
    expect(isFillerQuery("documentales", "Documentary")).toBe(true);
  });

  it("keeps the genre word when it isn't the query's genre, and keeps any real content", () => {
    expect(isFillerQuery("cartoons")).toBe(false);
    expect(isFillerQuery("cartoons", "Comedy")).toBe(false);
    expect(isFillerQuery("Day of the Dead animated", "Animation")).toBe(false);
    expect(isFillerQuery("musician", "Music")).toBe(false);
  });
});

describe("relaxedFilterSets", () => {
  it("drops the least trustworthy inferred filter first, keeping genre longest", () => {
    const sets = relaxedFilterSets({ kind: "film", country: "MX", genre: "Animation" }, {});
    expect(sets).toEqual([{ kind: "film", genre: "Animation" }, { genre: "Animation" }, {}]);
  });

  it("never drops a filter the caller chose explicitly", () => {
    const sets = relaxedFilterSets({ country: "MX", genre: "Animation", decade: 2010 }, { decade: 2010 });
    expect(sets).toEqual([{ genre: "Animation", decade: 2010 }, { decade: 2010 }]);
  });

  it("has nothing to retry when every filter is explicit", () => {
    expect(relaxedFilterSets({ genre: "Animation" }, { genre: "Animation" })).toEqual([]);
  });
});

describe("countFacetMatches", () => {
  const facets = {
    kind: "film",
    yearStart: 2014,
    countries: ["US"],
    genres: ["Animation", "Family"],
    contentAdvisory: "general",
    tags: ["theme:family", "inclusion_type:created_by"],
  };

  it("counts each inferred filter the title satisfies", () => {
    expect(countFacetMatches(facets, { genre: "Animation", decade: 2010, theme: "family", inclusionType: "created_by" })).toBe(4);
  });

  it("counts nothing for wrong guesses", () => {
    expect(countFacetMatches(facets, { genre: "Music", kind: "series", country: "MX", theme: "borderlands" })).toBe(0);
  });
});

describe("supportedInferredFilters", () => {
  it("drops guesses the words don't support (the live misses from #389)", () => {
    // Roma is a 2018 film set in the 70s: no kind word, and the decade is the setting.
    expect(
      supportedInferredFilters("the maid for a family in mexico city in the 70s", {
        kind: "series",
        decade: 1970,
        country: "MX",
        theme: "family",
        genre: "Drama",
      }),
    ).toEqual({ country: "MX", theme: "family" });
    expect(
      supportedInferredFilters("a boy who wants to be a musician but his family bans music", {
        kind: "film",
        theme: "family",
        inclusionType: "about_community",
        genre: "Drama",
      }),
    ).toEqual({ theme: "family" });
    expect(
      supportedInferredFilters("road trip with gael garcia bernal", { kind: "film", inclusionType: "led_by", genre: "Comedy" }),
    ).toEqual({});
  });

  it("keeps what the facet golden queries ask for", () => {
    expect(
      supportedInferredFilters("Latina showrunner sitcom about a Cuban-American family", {
        kind: "series",
        inclusionType: "led_by",
        genre: "Comedy",
        theme: "family",
        country: "CU",
      }),
    ).toEqual({ kind: "series", inclusionType: "led_by", genre: "Comedy", theme: "family" });
    expect(
      supportedInferredFilters("narco drama limited series produced by its own star", {
        kind: "series",
        genre: "Crime",
        inclusionType: "produced_by",
      }),
    ).toEqual({ kind: "series", genre: "Crime", inclusionType: "produced_by" });
    expect(supportedInferredFilters("Mexican family stories from the 90s", { decade: 1990, country: "MX", theme: "family" })).toEqual({
      decade: 1990,
      theme: "family",
    });
    expect(supportedInferredFilters("stand-up comedy special", { kind: "special", genre: "Comedy" })).toEqual({
      kind: "special",
      genre: "Comedy",
    });
  });

  it("reads Spanish, accents or not", () => {
    expect(supportedInferredFilters("películas animadas de los años 90", { kind: "film", genre: "Animation", decade: 1990 })).toEqual({
      kind: "film",
      genre: "Animation",
      decade: 1990,
    });
    expect(supportedInferredFilters("historias de inmigracion en la frontera", { theme: "borderlands", genre: "History" })).toEqual({
      theme: "borderlands",
    });
  });
});

describe("rerankWithBoosts", () => {
  const hits = Array.from({ length: 12 }, (_, i) => ({ titleId: `t${i}` }));

  it("lifts a boosted title several places, but not past the text's best match from ten down", () => {
    const ranked = rerankWithBoosts(hits, (id) => (id === "t10" ? 1 : 0)).map((h) => h.titleId);
    expect(ranked.indexOf("t10")).toBeGreaterThan(0);
    expect(ranked.indexOf("t10")).toBeLessThan(10);
    expect(ranked[0]).toBe("t0");
    // One match is worth less than ten rank positions near the top.
    expect(BOOST_PER_MATCH).toBeLessThan(1 / 61 - 1 / 71);
  });
});
