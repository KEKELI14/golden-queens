import { describe, expect, it } from "vitest";
import { parseInput } from "../form-input";
import { competitionFormSchema, standingFormSchema, tablePublishProblem } from "./schema";

const COMPETITION_ID = "7f9d2c1e-3b4a-4c5d-8e6f-1a2b3c4d5e6f";
const ROW = { competitionId: COMPETITION_ID, position: "1", teamName: "Accra Ladies", played: "10", won: "7", drawn: "2", lost: "1", goalsFor: "20", goalsAgainst: "8", points: "23" };

describe("competitionFormSchema", () => {
  it("makes the slug from the name and season when it is left blank", () => {
    const result = parseInput(competitionFormSchema, { name: "Greater Accra Women's League", season: "2027", kind: "league" });
    expect(result.ok && result.data.slug).toBe("greater-accra-women-s-league-2027");
  });

  it("stores the table date as midnight club time, and blank as none", () => {
    const dated = parseInput(competitionFormSchema, { name: "Cup", kind: "cup", standingsAsOf: "2027-03-14" });
    expect(dated.ok && dated.data.standingsAsOf?.toISOString()).toBe("2027-03-14T00:00:00.000Z");
    const blank = parseInput(competitionFormSchema, { name: "Cup", kind: "cup", standingsAsOf: "" });
    expect(blank.ok && blank.data.standingsAsOf).toBeNull();
    const bad = parseInput(competitionFormSchema, { name: "Cup", kind: "cup", standingsAsOf: "14/03/2027" });
    expect(!bad.ok && bad.fieldErrors.standingsAsOf).toBeTruthy();
  });

  it("refuses an unknown competition type", () => {
    const result = parseInput(competitionFormSchema, { name: "Cup", kind: "derby" });
    expect(!result.ok && result.fieldErrors.kind).toBeTruthy();
  });
});

describe("standingFormSchema", () => {
  it("accepts a row whose results add up to the games played", () => {
    const result = parseInput(standingFormSchema, ROW);
    expect(result.ok && result.data).toMatchObject({ position: 1, played: 10, points: 23, isGoldenQueens: false });
  });

  it("refuses a row whose won, drawn and lost do not add up to played", () => {
    const result = parseInput(standingFormSchema, { ...ROW, won: "8" });
    expect(!result.ok && result.fieldErrors.played).toMatch(/add up to 11, not 10/);
  });

  it("allows negative points after a deduction, but not negative games", () => {
    expect(parseInput(standingFormSchema, { ...ROW, points: "-3" }).ok).toBe(true);
    expect(parseInput(standingFormSchema, { ...ROW, lost: "-1", played: "8" }).ok).toBe(false);
  });

  it("requires a position and a team name", () => {
    const result = parseInput(standingFormSchema, { ...ROW, position: "", teamName: " " });
    expect(!result.ok && Object.keys(result.fieldErrors).sort()).toEqual(["position", "teamName"]);
  });
});

describe("tablePublishProblem", () => {
  it("needs rows and the date the table was correct on", () => {
    expect(tablePublishProblem({ standingsAsOf: new Date() }, 0)).toMatch(/rows/);
    expect(tablePublishProblem({ standingsAsOf: null }, 8)).toMatch(/date/);
    expect(tablePublishProblem({ standingsAsOf: new Date() }, 8)).toBeNull();
  });
});
