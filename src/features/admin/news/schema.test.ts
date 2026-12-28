import { describe, expect, it } from "vitest";
import { parseInput } from "../form-input";
import { articleFormSchema, categoryFormSchema, publishProblem } from "./schema";

describe("articleFormSchema", () => {
  it("makes the slug from the headline when it is left blank", () => {
    const result = parseInput(articleFormSchema, { title: "Season Opener: Golden Queens 2:1 Accra!", slug: "" });
    expect(result.ok && result.data.slug).toBe("season-opener-golden-queens-2-1-accra");
  });

  it("refuses a slug reserved for a site page", () => {
    const result = parseInput(articleFormSchema, { title: "Anything", slug: "category" });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.fieldErrors.slug).toMatch(/reserved/);
  });

  it("refuses a slug with characters a URL would mangle", () => {
    const result = parseInput(articleFormSchema, { title: "Anything", slug: "two  words/here" });
    expect(!result.ok && result.fieldErrors.slug).toBeTruthy();
  });

  it("requires a headline", () => {
    const result = parseInput(articleFormSchema, { title: "   " });
    expect(!result.ok && result.fieldErrors.title).toBe("Add a headline.");
  });

  it("reads the publication date as club time (GMT) and blank as none", () => {
    const set = parseInput(articleFormSchema, { title: "A", publishedAt: "2027-01-23T15:30" });
    expect(set.ok && set.data.publishedAt?.toISOString()).toBe("2027-01-23T15:30:00.000Z");
    const blank = parseInput(articleFormSchema, { title: "A", publishedAt: "" });
    expect(blank.ok && blank.data.publishedAt).toBeNull();
    const bad = parseInput(articleFormSchema, { title: "A", publishedAt: "next tuesday" });
    expect(!bad.ok && bad.fieldErrors.publishedAt).toBeTruthy();
  });

  it("turns form values into typed columns", () => {
    const result = parseInput(articleFormSchema, {
      title: "Report",
      excerpt: "",
      isFeatured: "on",
      readingMinutes: "4",
      coverId: "",
      categoryId: "",
    });
    expect(result.ok && result.data).toMatchObject({ excerpt: "", isFeatured: true, readingMinutes: 4, coverId: null, categoryId: null });
  });

  it("refuses a reading time outside 1 to 120 minutes", () => {
    expect(parseInput(articleFormSchema, { title: "A", readingMinutes: "0" }).ok).toBe(false);
    expect(parseInput(articleFormSchema, { title: "A", readingMinutes: "2.5" }).ok).toBe(false);
  });
});

describe("publishProblem", () => {
  it("blocks publishing an article with no text", () => {
    expect(publishProblem({ title: "Headline", body: "  " })).toMatch(/body is empty/);
    expect(publishProblem({ title: "Headline", body: "Words." })).toBeNull();
  });
});

describe("categoryFormSchema", () => {
  it("makes the slug from the name and defaults the order to 0", () => {
    const result = parseInput(categoryFormSchema, { name: "Match Reports", slug: "", sortOrder: "" });
    expect(result.ok && result.data).toMatchObject({ slug: "match-reports", sortOrder: 0, description: null });
  });
});
