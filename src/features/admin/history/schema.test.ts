import { describe, expect, it } from "vitest";
import { parseInput } from "../form-input";
import { milestoneFormSchema } from "./schema";

describe("milestoneFormSchema", () => {
  it("accepts a milestone known only by its year, with no summary", () => {
    const result = parseInput(milestoneFormSchema, { year: "2027", month: "", title: "First league season", summary: "" });
    expect(result.ok && result.data).toMatchObject({ year: 2027, month: null, title: "First league season", summary: "", sortOrder: 0 });
  });

  it("refuses a year before the club was founded", () => {
    const result = parseInput(milestoneFormSchema, { year: "2025", title: "Before the club" });
    expect(!result.ok && result.fieldErrors.year).toMatch(/2026/);
  });

  it("keeps months between 1 and 12", () => {
    expect(parseInput(milestoneFormSchema, { year: "2027", month: "13", title: "A" }).ok).toBe(false);
    const march = parseInput(milestoneFormSchema, { year: "2027", month: "3", title: "A" });
    expect(march.ok && march.data.month).toBe(3);
  });

  it("requires a title", () => {
    const result = parseInput(milestoneFormSchema, { year: "2027", title: "" });
    expect(!result.ok && result.fieldErrors.title).toBeTruthy();
  });
});
