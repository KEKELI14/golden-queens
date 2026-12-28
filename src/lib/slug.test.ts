import { describe, expect, it } from "vitest";
import { isValidSlug, slugify, SUGGESTED_SLUG_LENGTH } from "./slug";

describe("slugify", () => {
  it.each([
    ["Golden Queens 2:1 Accra Ladies!", "golden-queens-2-1-accra-ladies"],
    ["  Pre-season   training: week 1 ", "pre-season-training-week-1"],
    ["Ama Ofori’s debut", "ama-ofori-s-debut"],
    ["Café été", "cafe-ete"],
  ])("turns %j into a slug", (input, expected) => {
    expect(slugify(input)).toBe(expected);
    expect(isValidSlug(expected)).toBe(true);
  });

  it("returns an empty string when nothing usable is left", () => {
    expect(slugify("!!!")).toBe("");
  });

  it("cuts long titles at a word boundary", () => {
    const slug = slugify("word ".repeat(40));

    expect(slug.length).toBeLessThanOrEqual(SUGGESTED_SLUG_LENGTH);
    expect(slug.endsWith("-")).toBe(false);
    expect(isValidSlug(slug)).toBe(true);
  });
});
