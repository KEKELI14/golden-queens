import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { users } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { constraintResult } from "../run-action";
import { clearLockout, getAccount, insertAccount, listAccounts, lockActiveSuperAdmins, setAccountActive, setAccountRole, setOneTimePassword } from "./repository";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.close();
});

async function storedRow(id: string) {
  const [row] = await testDb.db.select().from(users).where(eq(users.id, id));
  return row!;
}

describe("administrator accounts", () => {
  let firstId: string;
  let secondId: string;

  it("creates an account that must choose its own password", async () => {
    ({ id: firstId } = await insertAccount(testDb.db, { name: "Akua Boateng", email: "akua@example.org", role: "super_admin" }, "hash-1"));
    const account = await getAccount(testDb.db, firstId);
    expect(account).toMatchObject({ name: "Akua Boateng", role: "super_admin", isActive: true, mustChangePassword: true, lastLoginAt: null });
    expect(account).not.toHaveProperty("passwordHash");
  });

  it("refuses a second account with the same email, beside the email field", async () => {
    const duplicate = await insertAccount(testDb.db, { name: "Someone Else", email: "akua@example.org", role: "editor" }, "hash-x").catch((error: unknown) => error);
    expect(constraintResult(duplicate)).toEqual({
      ok: false,
      message: expect.any(String),
      fieldErrors: { email: "An account already uses this email address." },
    });
  });

  it("counts only active super administrators", async () => {
    ({ id: secondId } = await insertAccount(testDb.db, { name: "Esi Owusu", email: "esi@example.org", role: "super_admin" }, "hash-2"));
    await insertAccount(testDb.db, { name: "Kofi Editor", email: "kofi@example.org", role: "editor" }, "hash-3");
    expect(await testDb.db.transaction((tx) => lockActiveSuperAdmins(tx))).toBe(2);

    await setAccountActive(testDb.db, secondId, false);
    expect(await testDb.db.transaction((tx) => lockActiveSuperAdmins(tx))).toBe(1);

    await setAccountActive(testDb.db, secondId, true);
    await setAccountRole(testDb.db, secondId, "content_admin");
    expect(await testDb.db.transaction((tx) => lockActiveSuperAdmins(tx))).toBe(1);
  });

  it("lists active accounts first, then by name", async () => {
    await setAccountActive(testDb.db, firstId, false);
    const names = (await listAccounts(testDb.db)).map((account) => account.name);
    expect(names).toEqual(["Esi Owusu", "Kofi Editor", "Akua Boateng"]);
    await setAccountActive(testDb.db, firstId, true);
  });

  it("gives a new one-time password and clears any lockout", async () => {
    await testDb.db.update(users).set({ failedLoginCount: 5, lockedUntil: new Date(Date.now() + 60_000), mustChangePassword: false }).where(eq(users.id, secondId));
    await setOneTimePassword(testDb.db, secondId, "hash-new");
    const row = await storedRow(secondId);
    expect(row).toMatchObject({ passwordHash: "hash-new", mustChangePassword: true, failedLoginCount: 0, lockedUntil: null });
  });

  it("clears failed sign-ins without touching the password", async () => {
    await testDb.db.update(users).set({ failedLoginCount: 3, lockedUntil: new Date(Date.now() + 60_000) }).where(eq(users.id, firstId));
    await clearLockout(testDb.db, firstId);
    const row = await storedRow(firstId);
    expect(row).toMatchObject({ passwordHash: "hash-1", failedLoginCount: 0, lockedUntil: null });
  });

  it("returns null for an account that does not exist", async () => {
    expect(await getAccount(testDb.db, "0b1c7d4e-6a2f-4c3b-9d8e-1f2a3b4c5d6e")).toBeNull();
  });
});
