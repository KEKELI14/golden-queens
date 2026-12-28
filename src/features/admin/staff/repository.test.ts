import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { staff } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { CONTENT_STATUSES } from "../content-status";
import { parseInput } from "../form-input";
import { parseListParams } from "../list-params";
import { getStaffMember, insertStaffMember, listAdminStaff, setStaffStatus, staffFormValues } from "./repository";
import { staffFormSchema, type StaffValues } from "./schema";

let testDb: TestDatabase;
const NOW = new Date("2027-02-01T12:00:00Z");

function valuesFrom(input: Record<string, string>): StaffValues {
  const result = parseInput(staffFormSchema, input);
  if (!result.ok) throw new Error(JSON.stringify(result.fieldErrors));
  const { id, ...values } = result.data;
  expect(id).toBeNull();
  return values;
}

const list = (query: Record<string, string>) => listAdminStaff(testDb.db, parseListParams(query, CONTENT_STATUSES));

beforeAll(async () => {
  testDb = await createTestDb();
  await testDb.db.insert(staff).values([
    { slug: "head-coach", name: "Esi Quaye", roleTitle: "Head Coach", department: "coaching" },
    { slug: "physio", name: "Kwame Ofori", roleTitle: "Physiotherapist", department: "medical", status: "archived" },
  ]);
});

afterAll(async () => {
  await testDb.close();
});

describe("listAdminStaff", () => {
  it("searches names and roles without case, and filters by status", async () => {
    expect((await list({ q: "quaye" })).rows.map((row) => row.slug)).toEqual(["head-coach"]);
    expect((await list({ q: "PHYSIO" })).rows.map((row) => row.slug)).toEqual(["physio"]);
    expect((await list({ status: "archived" })).rows.map((row) => row.slug)).toEqual(["physio"]);
    expect((await list({})).total).toBe(2);
  });
});

describe("staff writes", () => {
  it("saves qualifications as a list and shows them one per line in the form", async () => {
    const created = await insertStaffMember(testDb.db, {
      ...valuesFrom({ name: "Akua Sarpong", roleTitle: "Goalkeeping Coach", department: "goalkeeping", qualifications: "CAF C Licence\nFirst Aid in Sport" }),
      consentRecordedAt: null,
    });
    expect(created).toMatchObject({ status: "draft", qualifications: ["CAF C Licence", "First Aid in Sport"] });
    expect(staffFormValues(created).qualifications).toBe("CAF C Licence\nFirst Aid in Sport");
  });

  it("refuses at the database to publish without consent, and publishes with it", async () => {
    const without = await insertStaffMember(testDb.db, { ...valuesFrom({ name: "Yaw Boakye", roleTitle: "Analyst", department: "performance" }), consentRecordedAt: null });
    await expect(setStaffStatus(testDb.db, without.id, { status: "published", publishedAt: NOW })).rejects.toThrow();

    const consented = await insertStaffMember(testDb.db, {
      ...valuesFrom({ name: "Ama Frimpong", roleTitle: "Welfare Officer", department: "welfare", publicationConsent: "on" }),
      consentRecordedAt: NOW,
    });
    await setStaffStatus(testDb.db, consented.id, { status: "published", publishedAt: NOW });
    expect((await getStaffMember(testDb.db, consented.id))?.status).toBe("published");
  });
});
