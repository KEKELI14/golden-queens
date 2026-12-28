import { describe, expect, it } from "vitest";
import { parseInput } from "../form-input";
import { MAX_QUALIFICATION_LENGTH, MAX_QUALIFICATIONS, staffFormSchema, staffPublishProblem } from "./schema";

const BASE = { name: "Kofi Annan-Mensah", roleTitle: "Head Coach", department: "coaching" };

describe("staffFormSchema", () => {
  it("makes the slug from the name when it is left blank", () => {
    const result = parseInput(staffFormSchema, { ...BASE, slug: "" });
    expect(result.ok && result.data.slug).toBe("kofi-annan-mensah");
  });

  it("requires a name, a role and a department", () => {
    const result = parseInput(staffFormSchema, {});
    expect(!result.ok && Object.keys(result.fieldErrors).sort()).toEqual(["department", "name", "roleTitle"]);
  });

  it("reads one qualification per line, dropping bullets, blank lines and Windows line endings", () => {
    const result = parseInput(staffFormSchema, { ...BASE, qualifications: "- CAF C Licence\r\n\r\n• First Aid in Sport  \r\n" });
    expect(result.ok && result.data.qualifications).toEqual(["CAF C Licence", "First Aid in Sport"]);
  });

  it("stores no qualifications as an empty list", () => {
    const result = parseInput(staffFormSchema, { ...BASE, qualifications: "" });
    expect(result.ok && result.data.qualifications).toEqual([]);
  });

  it("limits how many qualifications are listed and how long each is", () => {
    const many = Array.from({ length: MAX_QUALIFICATIONS + 1 }, (_, index) => `Award ${index + 1}`).join("\n");
    const tooMany = parseInput(staffFormSchema, { ...BASE, qualifications: many });
    expect(!tooMany.ok && tooMany.fieldErrors.qualifications).toMatch(/at most/);
    const long = parseInput(staffFormSchema, { ...BASE, qualifications: "x".repeat(MAX_QUALIFICATION_LENGTH + 1) });
    expect(!long.ok && long.fieldErrors.qualifications).toMatch(/each qualification/);
  });
});

describe("staffPublishProblem", () => {
  it("blocks publishing until consent is on record", () => {
    expect(staffPublishProblem({ publicationConsent: false })).toMatch(/consent/);
    expect(staffPublishProblem({ publicationConsent: true })).toBeNull();
  });
});
