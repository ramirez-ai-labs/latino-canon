import { describe, expect, it } from "vitest";
import { blurbTextProblems, resolveBlurbSources, splitCitations, stripCitations } from "./blurb-sources.js";

describe("resolveBlurbSources", () => {
  it("rebuilds a legacy row's ids and texts the way ingest built them", () => {
    const resolved = resolveBlurbSources(
      [
        { kind: "synopsis", ref: "a-better-life-2011", quote: null },
        { kind: "credit", ref: "Chris Weitz", quote: null },
        { kind: "credit", ref: "Second Director", quote: null },
      ],
      { synopsis: "An Indigenous Latino American gardener in East L.A." },
    );
    expect(resolved.map((s) => [s.id, s.text])).toEqual([
      ["s1", "An Indigenous Latino American gardener in East L.A."],
      ["d0", "Directed by Chris Weitz."],
      ["d1", "Directed by Second Director."],
    ]);
  });

  it("keeps the id and text stored on newer rows", () => {
    const [s] = resolveBlurbSources([{ kind: "synopsis", ref: "x", quote: null, id: "s1", text: "Stored text." }], {
      synopsis: "Different, current synopsis.",
    });
    expect(s).toMatchObject({ id: "s1", text: "Stored text." });
  });
});

describe("citations", () => {
  const text = "A gardener works for wealthy landowners [s1]. Directed by Chris Weitz [d0].";

  it("strips markers for teasers", () => {
    expect(stripCitations(text)).toBe("A gardener works for wealthy landowners. Directed by Chris Weitz.");
  });

  it("splits text and cited ids in order", () => {
    expect(splitCitations(text)).toEqual([
      { text: "A gardener works for wealthy landowners" },
      { cite: "s1" },
      { text: ". Directed by Chris Weitz" },
      { cite: "d0" },
      { text: "." },
    ]);
  });

  it("handles a marker citing several sources", () => {
    const multi = "Directed by Javier Ruiz Caldera and Alberto de Toro [d0, d1].";
    expect(stripCitations(multi)).toBe("Directed by Javier Ruiz Caldera and Alberto de Toro.");
    expect(splitCitations(multi)).toEqual([
      { text: "Directed by Javier Ruiz Caldera and Alberto de Toro" },
      { cite: "d0" },
      { cite: "d1" },
      { text: "." },
    ]);
  });
});

describe("blurbTextProblems", () => {
  it("flags the judge-approved blurbs from 2026-09-26 that showed sources in the prose", () => {
    expect(
      blurbTextProblems(
        "The Year My Parents Went on Vacation is a film set in a Jewish neighborhood in 1970 Brazil, according to s1. The film won 32 awards, says a1.",
      ),
    ).toEqual(["bare source id", "names its source", "no citations"]);
    expect(blurbTextProblems("Casa Grande is a coming-of-age drama from Brazil, according to [s1].")).toEqual(["names its source"]);
    expect(blurbTextProblems("Rat Fever is a film about a poet in Recife. It won 28 awards, according to OMDb.")).toEqual([
      "names its source",
      "no citations",
    ]);
    expect(blurbTextProblems("The film won 32 awards, says a1.")).toEqual(["bare source id", "no citations"]);
    expect(
      blurbTextProblems(
        "Heli is a film where a young man must protect his family [s1]. The film was directed by Amat Escalante and won 18 awards, says [d0] and [a1].",
      ),
    ).toEqual(["names its source"]);
  });

  it("flags a blurb with no citation markers, which renders with no footnotes", () => {
    expect(blurbTextProblems("Behavior is a film about a boy's bond with his teacher. It was directed by Ernesto Daranas and won 21 awards.")).toEqual([
      "no citations",
    ]);
  });

  it("passes cited prose, including numbers and names that look like ids", () => {
    expect(blurbTextProblems("A gardener works for wealthy landowners [s1]. Directed by Chris Weitz [d0].")).toEqual([]);
    expect(blurbTextProblems("Directed by Javier Ruiz Caldera and Alberto de Toro [d0, d1].")).toEqual([]);
    expect(blurbTextProblems("7 Boxes is set in Asunción in 2012 [s1]. It won 8 awards [a1].")).toEqual([]);
    expect(blurbTextProblems("Virus-32 follows a mother in Montevideo [s1]. It premiered in the United States [a1].")).toEqual([]);
    expect(blurbTextProblems("A reporter notes the town's silence as it tells its story [s1].")).toEqual([]);
    expect(blurbTextProblems("It is set in the southern states [s1]. She says little [s1].")).toEqual([]);
  });

  it("flags a series or special called a film, the live blurbs of 2026-12-17", () => {
    const reina = { title: "La Reina del Sur", kind: "series" as const };
    expect(
      blurbTextProblems("La Reina del Sur is a series about a woman who becomes a drug trafficking legend [s1]. The film won 7 awards [a1].", reina),
    ).toEqual(["calls a series a film"]);
    expect(blurbTextProblems("Film about 2 Mexican-American sisters [s1].", { title: "Vida", kind: "series" })).toEqual(["calls a series a film"]);
    expect(
      blurbTextProblems("Cristela Alonzo: Lower Classy is a comedy special [s1]. The movie was taped in Texas [s1].", {
        title: "Cristela Alonzo: Lower Classy",
        kind: "special",
      }),
    ).toEqual(["calls a special a film"]);
  });

  it("passes a film called a film, a series called a series, and a title with Film in it", () => {
    expect(blurbTextProblems("The film is set in Recife [s1].", { title: "Rat Fever", kind: "film" })).toEqual([]);
    expect(blurbTextProblems("The series won 7 awards [a1].", { title: "La Reina del Sur", kind: "series" })).toEqual([]);
    expect(blurbTextProblems("Film Club follows a cinephile family [s1].", { title: "Film Club", kind: "series" })).toEqual([]);
    expect(blurbTextProblems("Filmed in Bogotá [s1].", { title: "X", kind: "series" })).toEqual([]);
  });
});
