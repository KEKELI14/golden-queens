import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { newsletterSubscribers } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { parseListParams } from "../list-params";
import { eraseSubscriber, listAdminSubscribers, listConfirmedSubscribers, subscriberCounts } from "./repository";
import { SUBSCRIBER_STATUSES } from "./schema";

let testDb: TestDatabase;
const ids: Record<string, string> = {};
const CONSENTED = new Date("2027-01-01T08:00:00Z");

beforeAll(async () => {
  testDb = await createTestDb();
  const rows = await testDb.db
    .insert(newsletterSubscribers)
    .values([
      {
        email: "ama@example.org",
        firstName: "Ama",
        status: "confirmed",
        consentedAt: CONSENTED,
        confirmedAt: new Date("2027-01-02T08:00:00Z"),
        createdAt: new Date("2027-01-01T08:00:00Z"),
      },
      {
        email: "esi@example.org",
        status: "confirmed",
        consentedAt: CONSENTED,
        confirmedAt: new Date("2027-01-01T09:00:00Z"),
        createdAt: new Date("2027-01-02T08:00:00Z"),
      },
      {
        email: "kofi@example.org",
        firstName: "Kofi",
        consentedAt: CONSENTED,
        confirmTokenHash: "token-hash",
        confirmTokenExpiresAt: new Date("2027-01-05T08:00:00Z"),
        createdAt: new Date("2027-01-03T08:00:00Z"),
      },
      {
        email: "yaw@example.org",
        status: "unsubscribed",
        consentedAt: CONSENTED,
        unsubscribedAt: new Date("2027-01-04T08:00:00Z"),
        createdAt: new Date("2027-01-04T08:00:00Z"),
      },
    ])
    .returning({ id: newsletterSubscribers.id, email: newsletterSubscribers.email });
  for (const row of rows) ids[row.email] = row.id;
});

afterAll(async () => {
  await testDb.close();
});

const list = (query: Record<string, string>) => listAdminSubscribers(testDb.db, parseListParams(query, SUBSCRIBER_STATUSES));

describe("listAdminSubscribers", () => {
  it("lists newest sign-ups first and filters by status", async () => {
    expect((await list({})).rows.map((row) => row.email)).toEqual(["yaw@example.org", "kofi@example.org", "esi@example.org", "ama@example.org"]);
    expect((await list({ status: "confirmed" })).rows.map((row) => row.email)).toEqual(["esi@example.org", "ama@example.org"]);
  });

  it("searches the address and the first name", async () => {
    expect((await list({ q: "KOFI" })).rows.map((row) => row.email)).toEqual(["kofi@example.org"]);
    expect((await list({ q: "ama" })).rows.map((row) => row.email)).toEqual(["ama@example.org"]);
  });

  it("never reads the confirmation token or the IP hash", async () => {
    const keys = Object.keys((await list({})).rows[0]!);
    expect(keys).not.toContain("confirmTokenHash");
    expect(keys).not.toContain("ipHash");
  });
});

describe("subscriberCounts", () => {
  it("counts each status, including those with none", async () => {
    expect(await subscriberCounts(testDb.db)).toEqual({ pending: 1, confirmed: 2, unsubscribed: 1 });
  });
});

describe("listConfirmedSubscribers", () => {
  it("exports only people who confirmed and stayed, in the order they confirmed", async () => {
    expect(await listConfirmedSubscribers(testDb.db)).toEqual([
      { email: "esi@example.org", firstName: null, confirmedAt: new Date("2027-01-01T09:00:00Z") },
      { email: "ama@example.org", firstName: "Ama", confirmedAt: new Date("2027-01-02T08:00:00Z") },
    ]);
  });
});

describe("eraseSubscriber", () => {
  it("removes the subscriber for good", async () => {
    const id = ids["yaw@example.org"]!;
    expect(await eraseSubscriber(testDb.db, id)).toEqual({ id });
    expect(await eraseSubscriber(testDb.db, id)).toBeNull();
    expect((await subscriberCounts(testDb.db)).unsubscribed).toBe(0);
  });
});
