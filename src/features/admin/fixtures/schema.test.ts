import { describe, expect, it } from "vitest";
import { parseInput } from "../form-input";
import { eventFormSchema, fixtureFormSchema } from "./schema";

const FIXTURE_ID = "7f9d2c1e-3b4a-4c5d-8e6f-1a2b3c4d5e6f";
const PLAYER_A = "0b7e1f8a-2c3d-4e5f-9a0b-1c2d3e4f5a6b";
const PLAYER_B = "1c8f2a9b-3d4e-4f60-8b1c-2d3e4f5a6b7c";
const MATCH = { opponentName: "Accra Ladies", kickoffAt: "2027-01-23T15:30", venueSide: "home", status: "scheduled" };

describe("fixtureFormSchema", () => {
  it("makes the slug from the match date and opponent", () => {
    const result = parseInput(fixtureFormSchema, MATCH);
    expect(result.ok && result.data.slug).toBe("2027-01-23-accra-ladies");
    expect(result.ok && result.data.kickoffAt.toISOString()).toBe("2027-01-23T15:30:00.000Z");
  });

  it("refuses slugs that would hide the results and tables pages", () => {
    for (const slug of ["results", "tables"]) {
      const result = parseInput(fixtureFormSchema, { ...MATCH, slug });
      expect(!result.ok && result.fieldErrors.slug).toMatch(/reserved/);
    }
  });

  it("needs both scores for a played match", () => {
    const result = parseInput(fixtureFormSchema, { ...MATCH, status: "completed", goalsFor: "2" });
    expect(!result.ok && result.fieldErrors.goalsAgainst).toMatch(/final score/);
    const played = parseInput(fixtureFormSchema, { ...MATCH, status: "completed", goalsFor: "2", goalsAgainst: "0" });
    expect(played.ok && played.data).toMatchObject({ goalsFor: 2, goalsAgainst: 0 });
  });

  it("refuses a score on a match that has not been played", () => {
    for (const status of ["scheduled", "postponed", "cancelled"]) {
      const result = parseInput(fixtureFormSchema, { ...MATCH, status, goalsFor: "1", goalsAgainst: "1" });
      expect(!result.ok && result.fieldErrors.goalsFor).toMatch(/no score/);
    }
  });

  it("lets a match in progress have both scores or neither, not one", () => {
    expect(parseInput(fixtureFormSchema, { ...MATCH, status: "live" }).ok).toBe(true);
    expect(parseInput(fixtureFormSchema, { ...MATCH, status: "live", goalsFor: "1", goalsAgainst: "0" }).ok).toBe(true);
    const half = parseInput(fixtureFormSchema, { ...MATCH, status: "live", goalsAgainst: "1" });
    expect(!half.ok && half.fieldErrors.goalsFor).toMatch(/both/);
  });

  it("requires a kick-off in the form's date and time format", () => {
    const result = parseInput(fixtureFormSchema, { ...MATCH, kickoffAt: "next Saturday" });
    expect(!result.ok && result.fieldErrors.kickoffAt).toBeTruthy();
  });
});

describe("eventFormSchema", () => {
  const event = (input: Record<string, string>) => parseInput(eventFormSchema, { fixtureId: FIXTURE_ID, ...input });

  it("records a Golden Queens goal with its scorer and assist", () => {
    const result = event({ kind: "goal", minute: "45", addedTime: "2", side: "club", playerId: PLAYER_A, relatedPlayerId: PLAYER_B });
    expect(result.ok && result.data).toMatchObject({ forGoldenQueens: true, playerId: PLAYER_A, relatedPlayerId: PLAYER_B, minute: 45, addedTime: 2 });
  });

  it("names Golden Queens players through their profiles, never by typed name", () => {
    const result = event({ kind: "yellow_card", side: "club", subjectName: "Ama Mensah" });
    expect(!result.ok && result.fieldErrors.subjectName).toMatch(/profile/);
  });

  it("names an opponent by typed name, never through a club profile", () => {
    const result = event({ kind: "goal", side: "opponent", playerId: PLAYER_A });
    expect(!result.ok && result.fieldErrors.playerId).toMatch(/opponent/);
    expect(event({ kind: "goal", side: "opponent", subjectName: "A. Boateng" }).ok).toBe(true);
  });

  it("treats an own goal as scored by a player of the other side", () => {
    // Counts for the opponent, so the scorer is one of ours: chosen by profile.
    expect(event({ kind: "own_goal", side: "opponent", playerId: PLAYER_A }).ok).toBe(true);
    // Counts for Golden Queens, so the scorer is an opponent: typed name only.
    expect(event({ kind: "own_goal", side: "club", playerId: PLAYER_A }).ok).toBe(false);
  });

  it("links a second player only for a Golden Queens goal or substitution, and not the same player", () => {
    const card = event({ kind: "red_card", side: "club", playerId: PLAYER_A, relatedPlayerId: PLAYER_B });
    expect(!card.ok && card.fieldErrors.relatedPlayerId).toBeTruthy();
    const same = event({ kind: "substitution", side: "club", playerId: PLAYER_A, relatedPlayerId: PLAYER_A });
    expect(!same.ok && same.fieldErrors.relatedPlayerId).toMatch(/different/);
  });

  it("needs a minute for added time, and text for a note", () => {
    const added = event({ kind: "goal", side: "club", addedTime: "3" });
    expect(!added.ok && added.fieldErrors.minute).toBeTruthy();
    const note = event({ kind: "note", side: "club" });
    expect(!note.ok && note.fieldErrors.note).toBe("Write the note.");
  });
});
