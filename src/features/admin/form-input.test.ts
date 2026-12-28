import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  checkbox,
  choice,
  clubDateTime,
  formToObject,
  integerOr,
  markdown,
  optionalBlock,
  optionalChoice,
  optionalDate,
  optionalId,
  optionalInteger,
  optionalLine,
  parseForm,
  requiredLine,
  slugInput,
  slugProblem,
  toClubDateTimeInput,
} from "./form-input";

function form(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.append(key, value);
  return data;
}

describe("formToObject", () => {
  it("keeps the first value of each field and strips control characters", () => {
    const data = form({ title: "Match\u0000 day" });
    data.append("title", "second value");

    expect(formToObject(data)).toEqual({ title: "Match day" });
  });

  it("treats __proto__ as an ordinary field name", () => {
    const data = new FormData();
    data.append("__proto__", "polluted");
    const values = formToObject(data);

    expect(values["__proto__"]).toBe("polluted");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("skips files and Next.js action fields", () => {
    const data = form({ $ACTION_ID_abc: "x", name: "Ama" });
    data.append("photo", new Blob(["x"]), "photo.jpg");

    expect(formToObject(data)).toEqual({ name: "Ama" });
  });
});

describe("parseForm", () => {
  const schema = z.object({ title: requiredLine("Add a title.", 10), note: optionalLine(20) });

  it("returns the parsed data", () => {
    expect(parseForm(schema, form({ title: "  Big   win ", note: "" }))).toEqual({
      ok: true,
      data: { title: "Big win", note: null },
    });
  });

  it("returns the first error for each field", () => {
    expect(parseForm(schema, form({ title: "" }))).toEqual({ ok: false, fieldErrors: { title: "Add a title." } });
    expect(parseForm(schema, form({ title: "far too long a title" }))).toMatchObject({
      ok: false,
      fieldErrors: { title: "Use at most 10 characters." },
    });
  });
});

describe("field schemas", () => {
  it("keeps paragraph breaks but folds runs of blank lines", () => {
    expect(optionalBlock(100).parse("First  \n\n\n\nSecond")).toBe("First\n\nSecond");
    expect(optionalBlock(100).parse(undefined)).toBeNull();
  });

  it("keeps Markdown as written", () => {
    expect(markdown(100).parse("  **Bold**  \nnext\n")).toBe("**Bold**  \nnext");
  });

  it("reads a checkbox as ticked only when posted", () => {
    expect(checkbox.parse("on")).toBe(true);
    expect(checkbox.parse(undefined)).toBe(false);
  });

  it("reads optional and defaulted whole numbers", () => {
    const shirt = optionalInteger(1, 99, "Use 1 to 99.");
    expect(shirt.parse("")).toBeNull();
    expect(shirt.parse("10")).toBe(10);
    expect(shirt.safeParse("100").success).toBe(false);
    expect(shirt.safeParse("7.5").success).toBe(false);
    expect(shirt.safeParse("ten").success).toBe(false);
    expect(integerOr(0, -999, 999, "Use a whole number.").parse("")).toBe(0);
  });

  it("reads ids, choices and dates", () => {
    expect(optionalId.parse("")).toBeNull();
    expect(optionalId.safeParse("not-a-uuid").success).toBe(false);
    expect(choice(["home", "away"], "Choose one.").safeParse("").success).toBe(false);
    expect(optionalChoice(["home", "away"], "Choose one.").parse("")).toBeNull();
    expect(optionalDate("Enter a date.").parse("2027-01-23")).toBe("2027-01-23");
    expect(optionalDate("Enter a date.").safeParse("23/01/2027").success).toBe(false);
  });

  it("reads club date-times as GMT and writes them back", () => {
    const kickoff = clubDateTime("Enter the kickoff.").parse("2027-01-23T15:00");

    expect(kickoff.toISOString()).toBe("2027-01-23T15:00:00.000Z");
    expect(toClubDateTimeInput(kickoff)).toBe("2027-01-23T15:00");
    expect(toClubDateTimeInput(null)).toBe("");
    expect(clubDateTime("Enter the kickoff.").safeParse("2027-13-40T99:00").success).toBe(false);
  });
});

describe("slugs", () => {
  it("lower-cases a typed slug", () => {
    expect(slugInput.parse("  Season-Opener ")).toBe("season-opener");
  });

  it("explains why a slug cannot be used", () => {
    expect(slugProblem("season-opener")).toBeNull();
    expect(slugProblem("")).toMatch(/Add a URL slug/);
    expect(slugProblem("two--hyphens")).toMatch(/single hyphens/);
    expect(slugProblem("results", ["results", "tables"])).toMatch(/reserved/);
  });
});
