import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fixtures, players, type Fixture } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { CONTENT_STATUSES } from "../content-status";
import { parseInput } from "../form-input";
import { parseListParams } from "../list-params";
import {
  deleteFixture,
  getFixture,
  insertEvent,
  insertFixture,
  insertSquadMember,
  listAdminFixtures,
  listEvents,
  listMatchPlayerOptions,
  listSquad,
  playersFitMatch,
  setSquadCaptain,
  updateFixture,
} from "./repository";
import { fixtureFormSchema, type FixtureStatusValue, type FixtureValues } from "./schema";

let testDb: TestDatabase;
let realMatch: Fixture;
let amaId: string;
let efuaId: string;
let demoPlayerId: string;

function fixtureValues(input: Record<string, string>): FixtureValues {
  const result = parseInput(fixtureFormSchema, { venueSide: "home", status: "scheduled", ...input });
  if (!result.ok) throw new Error(JSON.stringify(result.fieldErrors));
  const { id, ...values } = result.data;
  expect(id).toBeNull();
  return values;
}

const list = (query: Record<string, string>, match: FixtureStatusValue | null = null) =>
  listAdminFixtures(testDb.db, { ...parseListParams(query, CONTENT_STATUSES), match });

beforeAll(async () => {
  testDb = await createTestDb();
  const [ama, efua, demo] = await testDb.db
    .insert(players)
    .values([
      { slug: "ama-mensah", firstName: "Ama", lastName: "Mensah", position: "forward" },
      { slug: "efua-owusu", firstName: "Efua", lastName: "Owusu", position: "midfielder" },
      { slug: "demo-player", firstName: "Demo", lastName: "Player", position: "defender", isDemo: true },
    ])
    .returning();
  amaId = ama!.id;
  efuaId = efua!.id;
  demoPlayerId = demo!.id;

  realMatch = await insertFixture(testDb.db, fixtureValues({ opponentName: "Accra Ladies", kickoffAt: "2027-01-23T15:00", status: "completed", goalsFor: "2", goalsAgainst: "1" }));
  await insertFixture(testDb.db, fixtureValues({ opponentName: "Tema Stars", kickoffAt: "2027-02-06T15:00", round: "Matchday 2" }));
});

afterAll(async () => {
  await testDb.close();
});

describe("listAdminFixtures", () => {
  it("lists newest kick-off first and saves new fixtures as drafts", async () => {
    const page = await list({});
    expect(page.rows.map((row) => row.opponentName)).toEqual(["Tema Stars", "Accra Ladies"]);
    expect(page.rows.every((row) => row.publishStatus === "draft")).toBe(true);
  });

  it("searches opponents and rounds, and filters by match status", async () => {
    expect((await list({ q: "matchday 2" })).rows.map((row) => row.opponentName)).toEqual(["Tema Stars"]);
    expect((await list({}, "completed")).rows.map((row) => row.opponentName)).toEqual(["Accra Ladies"]);
  });
});

describe("fixture rules held by the database", () => {
  it("refuses a played match without a score, even if the form were bypassed", async () => {
    const values = fixtureValues({ opponentName: "Accra Ladies", kickoffAt: "2027-01-23T15:00", status: "completed", goalsFor: "2", goalsAgainst: "1" });
    await expect(updateFixture(testDb.db, realMatch.id, { ...values, goalsAgainst: null })).rejects.toThrow();
  });
});

describe("matchday squad and events", () => {
  it("offers and accepts only players of the same kind as the match", async () => {
    const options = await listMatchPlayerOptions(testDb.db, realMatch);
    expect(options.map((option) => option.value).sort()).toEqual([amaId, efuaId].sort());
    expect(options[0]?.label).toMatch(/not shown publicly/);
    expect(await playersFitMatch(testDb.db, realMatch, [amaId, null])).toBe(true);
    expect(await playersFitMatch(testDb.db, realMatch, [amaId, demoPlayerId])).toBe(false);
  });

  it("keeps one place per player and moves the captain's armband", async () => {
    const ama = await insertSquadMember(testDb.db, realMatch.id, { playerId: amaId, role: "starter", shirtNumber: null, isCaptain: true });
    const efua = await insertSquadMember(testDb.db, realMatch.id, { playerId: efuaId, role: "starter", shirtNumber: 8, isCaptain: false });
    await expect(insertSquadMember(testDb.db, realMatch.id, { playerId: amaId, role: "substitute", shirtNumber: null, isCaptain: false })).rejects.toThrow();

    await setSquadCaptain(testDb.db, efua);
    const squad = await listSquad(testDb.db, realMatch.id);
    expect(squad.filter((member) => member.isCaptain).map((member) => member.id)).toEqual([efua.id]);
    expect(squad.find((member) => member.id === ama.id)?.name).toBe("Ama Mensah");
  });

  it("lists events in match order with untimed notes last, naming linked players", async () => {
    await insertEvent(testDb.db, realMatch.id, { kind: "note", minute: null, addedTime: null, forGoldenQueens: true, playerId: null, relatedPlayerId: null, subjectName: null, note: "Played in heavy rain" });
    await insertEvent(testDb.db, realMatch.id, { kind: "goal", minute: 67, addedTime: null, forGoldenQueens: true, playerId: amaId, relatedPlayerId: efuaId, subjectName: null, note: null });
    await insertEvent(testDb.db, realMatch.id, { kind: "goal", minute: 45, addedTime: 2, forGoldenQueens: false, playerId: null, relatedPlayerId: null, subjectName: "A. Boateng", note: null });

    const events = await listEvents(testDb.db, realMatch.id);
    expect(events.map((event) => [event.kind, event.minute])).toEqual([
      ["goal", 45],
      ["goal", 67],
      ["note", null],
    ]);
    expect(events[1]).toMatchObject({ playerName: "Ama Mensah", relatedPlayerName: "Efua Owusu" });
  });

  it("deletes a fixture together with its squad and events", async () => {
    await deleteFixture(testDb.db, realMatch.id);
    expect(await getFixture(testDb.db, realMatch.id)).toBeNull();
    expect(await listSquad(testDb.db, realMatch.id)).toEqual([]);
    expect(await listEvents(testDb.db, realMatch.id)).toEqual([]);
    expect((await testDb.db.select().from(fixtures)).length).toBe(1);
  });
});
