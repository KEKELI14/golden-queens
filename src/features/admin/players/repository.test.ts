import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { players } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { CONTENT_STATUSES } from "../content-status";
import { parseInput } from "../form-input";
import { parseListParams } from "../list-params";
import { deletePlayer, getPlayer, insertPlayer, listAdminPlayers, playerMatchRecords, setPlayerStatus, updatePlayer } from "./repository";
import { playerFormSchema, type PlayerValues, type SquadValue } from "./schema";

let testDb: TestDatabase;
const NOW = new Date("2027-02-01T12:00:00Z");

function valuesFrom(input: Record<string, string>): PlayerValues {
  const result = parseInput(playerFormSchema, input);
  if (!result.ok) throw new Error(JSON.stringify(result.fieldErrors));
  const { id, ...values } = result.data;
  expect(id).toBeNull();
  return values;
}

const list = (query: Record<string, string>, squad: SquadValue | null = null) =>
  listAdminPlayers(testDb.db, { ...parseListParams(query, CONTENT_STATUSES), squad });

beforeAll(async () => {
  testDb = await createTestDb();
  await testDb.db.insert(players).values([
    { slug: "ama-mensah", firstName: "Ama", lastName: "Mensah", knownAs: "Maame", position: "midfielder", squad: "first_team" },
    { slug: "efua-owusu", firstName: "Efua", lastName: "Owusu", position: "goalkeeper", squad: "development" },
    { slug: "akosua-boateng", firstName: "Akosua", lastName: "Boateng", position: "forward", squad: "academy", status: "archived" },
  ]);
});

afterAll(async () => {
  await testDb.close();
});

describe("listAdminPlayers", () => {
  it("lists every status", async () => {
    expect((await list({})).total).toBe(3);
  });

  it("searches full names, known-as names and slugs without case", async () => {
    expect((await list({ q: "ama mensah" })).rows.map((row) => row.slug)).toEqual(["ama-mensah"]);
    expect((await list({ q: "MAAME" })).rows.map((row) => row.slug)).toEqual(["ama-mensah"]);
    expect((await list({ q: "owusu" })).rows.map((row) => row.slug)).toEqual(["efua-owusu"]);
  });

  it("filters by squad and by status", async () => {
    expect((await list({}, "development")).rows.map((row) => row.slug)).toEqual(["efua-owusu"]);
    expect((await list({ status: "archived" })).rows.map((row) => row.slug)).toEqual(["akosua-boateng"]);
  });
});

describe("player writes", () => {
  it("saves a new profile as a draft whatever it is given", async () => {
    const created = await insertPlayer(testDb.db, { ...valuesFrom({ firstName: "Adwoa", lastName: "Asante", position: "defender", squad: "first_team" }), consentRecordedAt: null });
    expect(created).toMatchObject({ slug: "adwoa-asante", status: "draft", publicationConsent: false });
  });

  it("refuses at the database to publish a profile without consent on record", async () => {
    const [draft] = await testDb.db.select().from(players).limit(1);
    await expect(setPlayerStatus(testDb.db, draft!.id, { status: "published", publishedAt: NOW })).rejects.toThrow();
    expect((await getPlayer(testDb.db, draft!.id))?.status).toBe("draft");
  });

  it("publishes once consent, its giver and the time it was recorded are stored", async () => {
    const created = await insertPlayer(testDb.db, {
      ...valuesFrom({ firstName: "Abena", lastName: "Darko", position: "forward", squad: "first_team", publicationConsent: "on", consentGivenBy: "player" }),
      consentRecordedAt: NOW,
    });
    await setPlayerStatus(testDb.db, created.id, { status: "published", publishedAt: NOW });
    expect((await getPlayer(testDb.db, created.id))?.status).toBe("published");
  });

  it("refuses at the database to keep a published profile live once consent is withdrawn", async () => {
    const created = await insertPlayer(testDb.db, {
      ...valuesFrom({ firstName: "Yaa", lastName: "Kyei", position: "defender", squad: "first_team", publicationConsent: "on", consentGivenBy: "guardian" }),
      consentRecordedAt: NOW,
    });
    await setPlayerStatus(testDb.db, created.id, { status: "published", publishedAt: NOW });
    const withdrawn = valuesFrom({ firstName: "Yaa", lastName: "Kyei", position: "defender", squad: "first_team" });
    await expect(updatePlayer(testDb.db, created.id, { ...withdrawn, consentRecordedAt: null })).rejects.toThrow();
    const takenDown = await updatePlayer(testDb.db, created.id, { ...withdrawn, consentRecordedAt: null, status: "draft" });
    expect(takenDown).toMatchObject({ status: "draft", publicationConsent: false });
  });

  it("reports no match records for a player who has none, then deletes her", async () => {
    const [row] = await testDb.db.select().from(players).limit(1);
    expect(await playerMatchRecords(testDb.db, row!.id)).toEqual({ squads: 0, events: 0 });
    expect((await deletePlayer(testDb.db, row!.id))?.id).toBe(row!.id);
    expect(await getPlayer(testDb.db, row!.id)).toBeNull();
  });
});
