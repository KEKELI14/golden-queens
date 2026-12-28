import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sessions, users } from "@/db/schema";
import { hashToken } from "@/lib/security/crypto";
import { createTestDb, type TestDatabase } from "@/test/db";
import {
  createSession,
  purgeExpiredSessions,
  revokeSession,
  revokeUserSessions,
  SESSION_POLICY,
  validateSessionToken,
} from "./session-store";

let testDb: TestDatabase;
let userId: string;
const START = new Date("2027-03-01T09:00:00Z");
const later = (ms: number) => new Date(START.getTime() + ms);

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.close();
});

beforeEach(async () => {
  await testDb.db.delete(users);
  const [user] = await testDb.db
    .insert(users)
    .values({ email: "editor@example.org", name: "Demo Editor", passwordHash: "x", role: "editor" })
    .returning();
  userId = user!.id;
});

describe("createSession", () => {
  it("stores only the hash of the token", async () => {
    const session = await createSession(testDb.db, userId, { now: START, userAgent: "Test browser" });

    const rows = await testDb.db.select().from(sessions);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(hashToken(session.token));
    expect(rows[0]!.id).not.toContain(session.token);
    expect(session.expiresAt).toEqual(later(SESSION_POLICY.absoluteMs));
  });
});

describe("validateSessionToken", () => {
  it("returns the admin for a live session", async () => {
    const { token } = await createSession(testDb.db, userId, { now: START });

    const valid = await validateSessionToken(testDb.db, token, later(60_000));

    expect(valid?.user).toEqual({
      id: userId,
      email: "editor@example.org",
      name: "Demo Editor",
      role: "editor",
      mustChangePassword: false,
    });
  });

  it.each([
    ["a missing token", undefined],
    ["an unknown token", "not-a-real-token"],
    ["an oversized token", "x".repeat(500)],
  ])("rejects %s", async (_label, token) => {
    expect(await validateSessionToken(testDb.db, token, START)).toBeNull();
  });

  it("ends a session at its fixed lifetime even when active", async () => {
    const { token } = await createSession(testDb.db, userId, { now: START });
    const step = SESSION_POLICY.idleMs / 2;
    for (let at = step; at < SESSION_POLICY.absoluteMs; at += step) {
      expect(await validateSessionToken(testDb.db, token, later(at))).not.toBeNull();
    }

    expect(await validateSessionToken(testDb.db, token, later(SESSION_POLICY.absoluteMs))).toBeNull();
    expect(await testDb.db.select().from(sessions)).toHaveLength(0);
  });

  it("ends a session after the idle timeout", async () => {
    const { token } = await createSession(testDb.db, userId, { now: START });

    expect(await validateSessionToken(testDb.db, token, later(SESSION_POLICY.idleMs))).toBeNull();
  });

  it("records activity no more often than the touch interval", async () => {
    const { token, sessionId } = await createSession(testDb.db, userId, { now: START });
    const lastSeen = async () =>
      (await testDb.db.select().from(sessions).where(eq(sessions.id, sessionId)))[0]!.lastSeenAt;

    await validateSessionToken(testDb.db, token, later(60_000));
    expect(await lastSeen()).toEqual(START);

    await validateSessionToken(testDb.db, token, later(SESSION_POLICY.touchIntervalMs));
    expect(await lastSeen()).toEqual(later(SESSION_POLICY.touchIntervalMs));
  });

  it("ends every session of a deactivated account", async () => {
    const { token } = await createSession(testDb.db, userId, { now: START });
    await testDb.db.update(users).set({ isActive: false }).where(eq(users.id, userId));

    expect(await validateSessionToken(testDb.db, token, later(1_000))).toBeNull();
  });

  it("reports when the account must change its password", async () => {
    await testDb.db.update(users).set({ mustChangePassword: true }).where(eq(users.id, userId));
    const { token } = await createSession(testDb.db, userId, { now: START });

    expect((await validateSessionToken(testDb.db, token, START))?.user.mustChangePassword).toBe(true);
  });
});

describe("revoking sessions", () => {
  it("signs out one session", async () => {
    const first = await createSession(testDb.db, userId, { now: START });
    const second = await createSession(testDb.db, userId, { now: START });

    await revokeSession(testDb.db, first.sessionId);

    expect(await validateSessionToken(testDb.db, first.token, START)).toBeNull();
    expect(await validateSessionToken(testDb.db, second.token, START)).not.toBeNull();
  });

  it("signs an account out everywhere except the session making the change", async () => {
    const current = await createSession(testDb.db, userId, { now: START });
    const other = await createSession(testDb.db, userId, { now: START });

    await revokeUserSessions(testDb.db, userId, current.sessionId);

    expect(await validateSessionToken(testDb.db, current.token, START)).not.toBeNull();
    expect(await validateSessionToken(testDb.db, other.token, START)).toBeNull();

    await revokeUserSessions(testDb.db, userId);
    expect(await validateSessionToken(testDb.db, current.token, START)).toBeNull();
  });

  it("purges expired and idle sessions but keeps live ones", async () => {
    await createSession(testDb.db, userId, { now: START });
    const fresh = await createSession(testDb.db, userId, { now: later(SESSION_POLICY.idleMs) });

    await purgeExpiredSessions(testDb.db, later(SESSION_POLICY.idleMs + 1_000));

    const rows = await testDb.db.select().from(sessions);
    expect(rows.map((row) => row.id)).toEqual([fresh.sessionId]);
  });
});
