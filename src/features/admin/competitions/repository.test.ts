import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { competitions, fixtures } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { CONTENT_STATUSES } from "../content-status";
import { parseListParams } from "../list-params";
import { insertStanding, listAdminCompetitions, listStandings, setStandingsStatus, updateStanding } from "./repository";
import type { StandingValues } from "./schema";

let testDb: TestDatabase;
let leagueId: string;
let cupId: string;

const row = (teamName: string, position: number, extra: Partial<StandingValues> = {}): StandingValues => ({
  position,
  teamName,
  isGoldenQueens: false,
  played: 2,
  won: 1,
  drawn: 1,
  lost: 0,
  goalsFor: 3,
  goalsAgainst: 1,
  points: 4,
  note: null,
  ...extra,
});

beforeAll(async () => {
  testDb = await createTestDb();
  const [league, cup] = await testDb.db
    .insert(competitions)
    .values([
      { slug: "regional-league-2027", name: "Regional League", season: "2027", kind: "league" },
      { slug: "fa-cup-2027", name: "FA Cup", season: "2027", kind: "cup" },
    ])
    .returning();
  leagueId = league!.id;
  cupId = cup!.id;
  await testDb.db.insert(fixtures).values([
    { slug: "2027-01-23-accra-ladies", opponentName: "Accra Ladies", kickoffAt: new Date("2027-01-23T15:00:00Z"), competitionId: leagueId },
    { slug: "2027-02-06-tema-stars", opponentName: "Tema Stars", kickoffAt: new Date("2027-02-06T15:00:00Z"), competitionId: leagueId },
  ]);
});

afterAll(async () => {
  await testDb.close();
});

describe("listAdminCompetitions", () => {
  it("counts each competition's fixtures and searches names", async () => {
    const page = await listAdminCompetitions(testDb.db, parseListParams({ q: "regional" }, CONTENT_STATUSES));
    expect(page.rows).toEqual([expect.objectContaining({ name: "Regional League", fixtureCount: 2 })]);
    const all = await listAdminCompetitions(testDb.db, parseListParams({}, CONTENT_STATUSES));
    expect(all.rows.find((competition) => competition.id === cupId)?.fixtureCount).toBe(0);
  });
});

describe("table rows", () => {
  it("lists rows by position", async () => {
    await insertStanding(testDb.db, leagueId, row("Tema Stars", 2));
    await insertStanding(testDb.db, leagueId, row("Golden Queens", 1, { isGoldenQueens: true }));
    expect((await listStandings(testDb.db, leagueId)).map((standing) => standing.teamName)).toEqual(["Golden Queens", "Tema Stars"]);
  });

  it("refuses at the database a row whose results do not add up", async () => {
    await expect(insertStanding(testDb.db, leagueId, row("Accra Ladies", 3, { won: 2 }))).rejects.toThrow();
  });

  it("refuses at the database a second Golden Queens row or a repeated team", async () => {
    await expect(insertStanding(testDb.db, leagueId, row("GQ again", 3, { isGoldenQueens: true }))).rejects.toThrow();
    await expect(insertStanding(testDb.db, leagueId, row("Tema Stars", 3))).rejects.toThrow();
  });

  it("edits a row only through its own competition", async () => {
    const [first] = await listStandings(testDb.db, leagueId);
    expect(await updateStanding(testDb.db, first!.id, cupId, row("Hijacked", 1))).toBeNull();
    expect((await updateStanding(testDb.db, first!.id, leagueId, row("Golden Queens", 1, { isGoldenQueens: true, points: 6 })))?.points).toBe(6);
  });

  it("refuses at the database to publish a table without the date it was correct on", async () => {
    await expect(setStandingsStatus(testDb.db, leagueId, "published")).rejects.toThrow();
  });
});
