import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { users } from "@/db/schema";
import { readPublicSettings } from "@/lib/settings/repository";
import { createTestDb, type TestDatabase } from "@/test/db";
import { deleteSetting, readStoredSettings, saveSetting } from "./repository";

let testDb: TestDatabase;
let userId: string;

beforeAll(async () => {
  testDb = await createTestDb();
  const [user] = await testDb.db.insert(users).values({ email: "settings@example.org", name: "Settings Admin", passwordHash: "x" }).returning();
  userId = user!.id;
});

afterAll(async () => {
  await testDb.close();
});

describe("site settings", () => {
  it("starts with nothing set", async () => {
    expect(await readStoredSettings(testDb.db)).toEqual({});
  });

  it("saves, replaces and reads back a setting with who changed it", async () => {
    await saveSetting(testDb.db, "contact", { email: "old@example.org", phone: null, whatsapp: null }, userId);
    await saveSetting(testDb.db, "contact", { email: "info@example.org", phone: null, whatsapp: null }, userId);
    const stored = await readStoredSettings(testDb.db);
    expect(stored.contact).toMatchObject({ value: { email: "info@example.org", phone: null, whatsapp: null }, updatedByName: "Settings Admin" });
    expect((await readPublicSettings(testDb.db)).settings.contact.email).toBe("info@example.org");
  });

  it("removes a setting so the site stops showing it", async () => {
    await saveSetting(testDb.db, "location", { verified: true, latitude: 5.6, longitude: -0.18, directions: null }, userId);
    expect((await readPublicSettings(testDb.db)).settings.location).not.toBeNull();
    expect(await deleteSetting(testDb.db, "location")).toBe(true);
    expect(await deleteSetting(testDb.db, "location")).toBe(false);
    expect((await readPublicSettings(testDb.db)).settings.location).toBeNull();
  });
});
