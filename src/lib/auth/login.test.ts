import { desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { auditLogs, rateLimits, sessions, users } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { attemptLogin, LOGIN_POLICY, loginInputSchema, type LoginContext } from "./login";
import { hashPassword } from "./password";
import { validateSessionToken } from "./session-store";

let testDb: TestDatabase;
let context: LoginContext;
const NOW = new Date("2027-03-01T09:00:00Z");
const PASSWORD = "stronger together 2026";
const SECRET = "test-secret-that-is-at-least-32-characters-long";

async function lastAudit() {
  const [entry] = await testDb.db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(1);
  return entry!;
}

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.close();
});

beforeEach(async () => {
  await testDb.db.delete(users);
  await testDb.db.delete(rateLimits);
  await testDb.db.insert(users).values({
    email: "admin@example.org",
    name: "Demo Admin",
    passwordHash: await hashPassword(PASSWORD, { N: 2 ** 10, r: 8, p: 1 }),
    role: "super_admin",
  });
  context = { db: testDb.db, secret: SECRET, clientIp: "203.0.113.9", userAgent: "Test browser", now: NOW };
});

describe("loginInputSchema", () => {
  it("normalises the email for lookup", () => {
    expect(loginInputSchema.parse({ email: "  Admin@Example.ORG ", password: "x" }).email).toBe("admin@example.org");
  });

  it("requires both fields", () => {
    expect(loginInputSchema.safeParse({ email: "", password: "" }).success).toBe(false);
  });
});

describe("attemptLogin", () => {
  it("signs in with the right password and opens a session", async () => {
    const outcome = await attemptLogin(context, { email: "admin@example.org", password: PASSWORD });

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.user.role).toBe("super_admin");
    expect(await validateSessionToken(testDb.db, outcome.token, NOW)).not.toBeNull();
    const [user] = await testDb.db.select().from(users);
    expect(user!.lastLoginAt).toEqual(NOW);
    const entry = await lastAudit();
    expect(entry.action).toBe("auth.login");
    expect(entry.actorEmail).toBe("admin@example.org");
    expect(entry.ipHash).not.toContain("203.0.113.9");
  });

  it("refuses an unknown email the same way as a wrong password, without recording the email", async () => {
    const unknown = await attemptLogin(context, { email: "nobody@example.org", password: PASSWORD });
    const unknownAudit = await lastAudit();
    const wrong = await attemptLogin(context, { email: "admin@example.org", password: "not the password" });

    expect(unknown).toEqual({ ok: false, reason: "invalid" });
    expect(wrong).toEqual({ ok: false, reason: "invalid" });
    expect(unknownAudit.action).toBe("auth.login_failed");
    expect(unknownAudit.entityId).toBeNull();
    expect(JSON.stringify(unknownAudit)).not.toContain("nobody@example.org");
  });

  it("refuses a deactivated account even with the right password", async () => {
    await testDb.db.update(users).set({ isActive: false });

    expect(await attemptLogin(context, { email: "admin@example.org", password: PASSWORD })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(await testDb.db.select().from(sessions)).toHaveLength(0);
  });

  it("pauses the account after five wrong passwords in a row, then lets it in once the pause ends", async () => {
    for (let attempt = 1; attempt <= LOGIN_POLICY.maxFailures; attempt += 1) {
      await attemptLogin(context, { email: "admin@example.org", password: `wrong guess ${attempt}` });
    }
    expect((await lastAudit()).action).toBe("auth.account_locked");

    const duringPause = await attemptLogin(context, { email: "admin@example.org", password: PASSWORD });
    expect(duringPause).toEqual({ ok: false, reason: "invalid" });

    await testDb.db.delete(rateLimits);
    const afterPause = await attemptLogin(
      { ...context, now: new Date(NOW.getTime() + LOGIN_POLICY.lockMs + 1_000) },
      { email: "admin@example.org", password: PASSWORD },
    );
    expect(afterPause.ok).toBe(true);
    const [user] = await testDb.db.select().from(users);
    expect(user!.failedLoginCount).toBe(0);
    expect(user!.lockedUntil).toBeNull();
  });

  it("resets the failure count after a successful sign-in", async () => {
    await attemptLogin(context, { email: "admin@example.org", password: "wrong once" });
    await attemptLogin(context, { email: "admin@example.org", password: PASSWORD });

    const [user] = await testDb.db.select().from(users).where(eq(users.email, "admin@example.org"));
    expect(user!.failedLoginCount).toBe(0);
  });

  it("throttles one address trying many accounts", async () => {
    for (let attempt = 0; attempt < LOGIN_POLICY.perIp.limit; attempt += 1) {
      await attemptLogin(context, { email: `guess${attempt}@example.org`, password: "guess" });
    }

    expect(await attemptLogin(context, { email: "admin@example.org", password: PASSWORD })).toEqual({
      ok: false,
      reason: "throttled",
    });
  });

  it("throttles many addresses trying one account", async () => {
    for (let attempt = 0; attempt < LOGIN_POLICY.perAccount.limit; attempt += 1) {
      await attemptLogin({ ...context, clientIp: `198.51.100.${attempt}` }, { email: "target@example.org", password: "guess" });
    }

    const outcome = await attemptLogin({ ...context, clientIp: "198.51.100.200" }, { email: "target@example.org", password: "guess" });
    expect(outcome).toEqual({ ok: false, reason: "throttled" });
  });
});
