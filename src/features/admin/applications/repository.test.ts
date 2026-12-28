import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { academyApplications, users } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { parseListParams } from "../list-params";
import { eraseApplication, getApplication, getApplicationSummary, listAdminApplications, saveApplicationReview } from "./repository";
import { APPLICATION_FILTERS } from "./schema";

let testDb: TestDatabase;
let reviewerId: string;
const ids: Record<string, string> = {};

const CONSENTED = new Date("2027-01-10T09:00:00Z");

const adult = (reference: string, firstName: string, lastName: string, area: string, status: "received" | "accepted", day: number) => ({
  reference,
  status,
  firstName,
  lastName,
  dateOfBirth: "2004-03-02",
  area,
  phone: "+233200000001",
  email: `${firstName.toLowerCase()}@example.org`,
  consentGivenBy: "applicant",
  consentDataProcessing: true,
  consentSafeguarding: true,
  consentedAt: CONSENTED,
  ipHash: "hash-not-for-admins",
  createdAt: new Date(`2027-01-${String(day).padStart(2, "0")}T09:00:00Z`),
});

beforeAll(async () => {
  testDb = await createTestDb();
  const { db } = testDb;
  const [reviewer] = await db.insert(users).values({ email: "reviewer@example.org", name: "Reviewer", passwordHash: "x" }).returning();
  reviewerId = reviewer!.id;

  const rows = await db
    .insert(academyApplications)
    .values([
      adult("GQ-TEST-AAAA", "Ama", "Mensah", "Tema", "received", 10),
      adult("GQ-TEST-CCCC", "Akosua", "Owusu", "Accra", "accepted", 11),
      {
        reference: "GQ-TEST-BBBB",
        status: "under_review",
        firstName: "Efua",
        lastName: "Boateng",
        dateOfBirth: "2013-05-20",
        area: "Kasoa",
        consentGivenBy: "guardian",
        guardianName: "Abena Boateng",
        guardianRelationship: "mother",
        guardianPhone: "+233200000002",
        guardianEmail: "abena@example.org",
        consentDataProcessing: true,
        consentSafeguarding: true,
        consentPhotography: false,
        consentedAt: CONSENTED,
        createdAt: new Date("2027-01-12T09:00:00Z"),
      },
    ])
    .returning({ id: academyApplications.id, reference: academyApplications.reference });
  for (const row of rows) ids[row.reference] = row.id;
});

afterAll(async () => {
  await testDb.close();
});

const list = (query: Record<string, string>) => listAdminApplications(testDb.db, parseListParams(query, APPLICATION_FILTERS));

describe("listAdminApplications", () => {
  it("lists every application, newest first", async () => {
    const page = await list({});
    expect(page.total).toBe(3);
    expect(page.rows.map((row) => row.reference)).toEqual(["GQ-TEST-BBBB", "GQ-TEST-CCCC", "GQ-TEST-AAAA"]);
  });

  it("filters to applications waiting for a decision", async () => {
    const page = await list({ status: "pending" });
    expect(page.rows.map((row) => row.reference)).toEqual(["GQ-TEST-BBBB", "GQ-TEST-AAAA"]);
  });

  it("filters to one status", async () => {
    const page = await list({ status: "accepted" });
    expect(page.rows.map((row) => row.reference)).toEqual(["GQ-TEST-CCCC"]);
  });

  it("ignores a status it does not know", async () => {
    expect((await list({ status: "hired" })).total).toBe(3);
  });

  it("searches the full name, the reference and the area", async () => {
    expect((await list({ q: "ama mens" })).rows.map((row) => row.reference)).toEqual(["GQ-TEST-AAAA"]);
    expect((await list({ q: "test-cccc" })).rows.map((row) => row.reference)).toEqual(["GQ-TEST-CCCC"]);
    expect((await list({ q: "kasoa" })).rows.map((row) => row.reference)).toEqual(["GQ-TEST-BBBB"]);
  });

  it("treats LIKE wildcards in a search as text", async () => {
    expect((await list({ q: "%" })).total).toBe(0);
  });

  it("leaves contact details and the IP hash out of the list", async () => {
    const [row] = (await list({})).rows;
    const keys = Object.keys(row!);
    for (const field of ["phone", "email", "guardianPhone", "guardianEmail", "guardianName", "ipHash", "adminNotes"]) {
      expect(keys).not.toContain(field);
    }
  });
});

describe("getApplication", () => {
  it("reads the guardian's details for a player under 18, but never the IP hash", async () => {
    const application = await getApplication(testDb.db, ids["GQ-TEST-BBBB"]!);
    expect(application).toMatchObject({
      firstName: "Efua",
      consentGivenBy: "guardian",
      guardianName: "Abena Boateng",
      guardianRelationship: "mother",
      consentPhotography: false,
      reviewerName: null,
    });
    expect(Object.keys(application!)).not.toContain("ipHash");
  });

  it("returns null for an id that does not exist", async () => {
    expect(await getApplication(testDb.db, "00000000-0000-4000-8000-000000000000")).toBeNull();
  });
});

describe("saveApplicationReview", () => {
  it("records the status, the notes and who reviewed it", async () => {
    const now = new Date("2027-01-15T12:00:00Z");
    const id = ids["GQ-TEST-AAAA"]!;
    const saved = await saveApplicationReview(testDb.db, { id, status: "trial_invited", adminNotes: "Invite to Saturday's session." }, reviewerId, now);
    expect(saved).toBe(true);

    const application = await getApplication(testDb.db, id);
    expect(application).toMatchObject({ status: "trial_invited", adminNotes: "Invite to Saturday's session.", reviewerName: "Reviewer", reviewedAt: now });
    expect(await getApplicationSummary(testDb.db, id)).toEqual({
      id,
      reference: "GQ-TEST-AAAA",
      status: "trial_invited",
      adminNotes: "Invite to Saturday's session.",
    });
  });

  it("reports when the application no longer exists", async () => {
    const saved = await saveApplicationReview(
      testDb.db,
      { id: "00000000-0000-4000-8000-000000000000", status: "accepted", adminNotes: null },
      reviewerId,
      new Date(),
    );
    expect(saved).toBe(false);
  });
});

describe("eraseApplication", () => {
  it("removes every detail and returns only the reference", async () => {
    const id = ids["GQ-TEST-CCCC"]!;
    expect(await eraseApplication(testDb.db, id)).toEqual({ id, reference: "GQ-TEST-CCCC" });
    expect(await getApplication(testDb.db, id)).toBeNull();
    expect(await eraseApplication(testDb.db, id)).toBeNull();
  });
});
