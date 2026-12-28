import { describe, expect, it } from "vitest";
import { parseInput } from "../form-input";
import { playerFormSchema, playerPublishProblem } from "./schema";

const BASE = { firstName: "Ama", lastName: "Mensah", position: "midfielder", squad: "first_team" };

describe("playerFormSchema", () => {
  it("makes the slug from the full name when it is left blank", () => {
    const result = parseInput(playerFormSchema, { ...BASE, slug: "" });
    expect(result.ok && result.data.slug).toBe("ama-mensah");
  });

  it("refuses the slug reserved for the technical team page", () => {
    const result = parseInput(playerFormSchema, { ...BASE, slug: "staff" });
    expect(!result.ok && result.fieldErrors.slug).toMatch(/reserved/);
  });

  it("requires a position and a squad", () => {
    const result = parseInput(playerFormSchema, { firstName: "Ama", lastName: "Mensah" });
    expect(!result.ok && result.fieldErrors.position).toBe("Choose a position.");
    expect(!result.ok && result.fieldErrors.squad).toBe("Choose a squad.");
  });

  it("keeps shirt numbers between 1 and 99 and blank as none", () => {
    expect(parseInput(playerFormSchema, { ...BASE, shirtNumber: "0" }).ok).toBe(false);
    expect(parseInput(playerFormSchema, { ...BASE, shirtNumber: "100" }).ok).toBe(false);
    const blank = parseInput(playerFormSchema, { ...BASE, shirtNumber: "" });
    expect(blank.ok && blank.data.shirtNumber).toBeNull();
    const ten = parseInput(playerFormSchema, { ...BASE, shirtNumber: "10" });
    expect(ten.ok && ten.data.shirtNumber).toBe(10);
  });

  it("refuses consent that does not say who gave it", () => {
    const result = parseInput(playerFormSchema, { ...BASE, publicationConsent: "on" });
    expect(!result.ok && result.fieldErrors.consentGivenBy).toMatch(/who gave consent/);
  });

  it("accepts consent given by a parent or guardian", () => {
    const result = parseInput(playerFormSchema, { ...BASE, publicationConsent: "on", consentGivenBy: "guardian" });
    expect(result.ok && result.data).toMatchObject({ publicationConsent: true, consentGivenBy: "guardian" });
  });

  it("refuses a consent giver outside the list", () => {
    const result = parseInput(playerFormSchema, { ...BASE, publicationConsent: "on", consentGivenBy: "coach" });
    expect(!result.ok && result.fieldErrors.consentGivenBy).toBeTruthy();
  });
});

describe("playerPublishProblem", () => {
  it("blocks publishing until consent and its giver are on record", () => {
    expect(playerPublishProblem({ publicationConsent: false, consentGivenBy: null })).toMatch(/consent/);
    expect(playerPublishProblem({ publicationConsent: true, consentGivenBy: null })).toMatch(/consent/);
    expect(playerPublishProblem({ publicationConsent: true, consentGivenBy: "player" })).toBeNull();
  });
});
