import { describe, expect, it } from "vitest";
import { blurbUser, type Title } from "@latino-canon/core";
import { blurbSources } from "./ai.js";

const title = (overrides: Partial<Title> = {}): Title =>
  ({
    id: "heli-2013",
    imdbId: "tt2852376",
    title: "Heli",
    yearStart: 2013,
    kind: "film",
    synopsis: "A young man in rural Mexico is drawn into the drug war.",
    credits: [
      { role: "director", order: 0, person: { name: "Amat Escalante" } },
      { role: "cast", order: 0, person: { name: "Armando Espitia" } },
    ],
    ...overrides,
  }) as Title;

describe("blurbSources", () => {
  it("names the work in each credit, so the model can refer to it and the judge can check it", () => {
    expect(blurbSources(title(), null).map((s) => [s.id, s.kind, s.text])).toEqual([
      ["s1", "synopsis", "A young man in rural Mexico is drawn into the drug war."],
      ["d0", "credit", "Heli (2013) is directed by Amat Escalante."],
    ]);
  });

  it("adds OMDb's awards line as a citable source", () => {
    const award = blurbSources(title(), "Won 1 award at Cannes. 12 wins & 20 nominations total.").find((s) => s.kind === "award");
    expect(award).toMatchObject({
      id: "a1",
      ref: "tt2852376",
      text: "Heli (2013) awards (OMDb): Won 1 award at Cannes. 12 wins & 20 nominations total.",
    });
  });

  it("skips the synopsis source when there is no synopsis", () => {
    expect(blurbSources(title({ synopsis: null }), null).map((s) => s.id)).toEqual(["d0"]);
  });
});

describe("blurbUser", () => {
  // Found live (2026-12-17): 33 of 37 series and specials were called "the film".
  it("tells the model what kind of work it is, outside the citable SOURCES", () => {
    const vida = title({ id: "vida-2018", title: "Vida", yearStart: 2018, kind: "series", credits: [] });
    const lines = blurbUser(vida, blurbSources(vida, null)).split("\n");
    expect(lines[0]).toBe('WORK: Vida (2018), a TV series - call it "the series", never "the film".');
    expect(lines[1]).toBe("SOURCES:");
    expect(lines.slice(2).every((l) => l.startsWith("["))).toBe(true);
  });

  it("names a special and a film too", () => {
    expect(blurbUser(title({ kind: "special" }), [])).toContain("a stand-up comedy special");
    expect(blurbUser(title(), [])).toContain('Heli (2013), a film - call it "the film".');
  });
});
