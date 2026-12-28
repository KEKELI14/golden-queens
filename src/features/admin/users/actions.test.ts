import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auditLogs, sessions, users } from "@/db/schema";
import { verifyPassword } from "@/lib/auth/password";
import type { Role } from "@/lib/auth/permissions";
import { createSession, type ValidSession } from "@/lib/auth/session-store";
import { createTestDb, type TestDatabase } from "@/test/db";
import { DENIED_MESSAGE } from "../run-action";
import { changeAccountAccess, changeAccountRole, createAccount, resetAccountPassword } from "./actions";
import { insertAccount } from "./repository";
import { LAST_SUPER_ADMIN_MESSAGE, OWN_ACCOUNT_MESSAGE } from "./schema";

/*
 * The account actions run as they do on the server, against a real migrated
 * database. Only the request (who is signed in, and the server's database)
 * and Next's cache calls are stood in for.
 */

const auth = vi.hoisted(() => ({
  resolveAdminContext: vi.fn(),
  getAdminSession: vi.fn(),
}));

vi.mock("@/lib/auth/dal", () => auth);
vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag: vi.fn() }));
vi.mock("next/navigation", () => ({ unstable_rethrow: vi.fn() }));

interface Person {
  id: string;
  name: string;
  email: string;
}

let testDb: TestDatabase;
let chair: Person;
let deputy: Person;
let editor: Person;

async function addPerson(name: string, email: string, role: Role): Promise<Person> {
  const { id } = await insertAccount(testDb.db, { name, email, role }, "not-a-real-hash");
  return { id, name, email };
}

/** Signs `person` in with `role`, which may be out of date, as a request already in flight would be. */
function signedInAs(person: Person, role: Role): void {
  const session: ValidSession = {
    sessionId: `session-${person.id}`,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    user: { ...person, role, mustChangePassword: false },
  };
  auth.getAdminSession.mockResolvedValue(session);
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

async function stored(person: Person) {
  const [row] = await testDb.db.select().from(users).where(eq(users.id, person.id));
  return row!;
}

async function auditTrail() {
  return testDb.db.select({ action: auditLogs.action, actorId: auditLogs.actorId, entityId: auditLogs.entityId, summary: auditLogs.summary }).from(auditLogs);
}

async function sessionCount(person: Person): Promise<number> {
  return (await testDb.db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, person.id))).length;
}

beforeEach(async () => {
  testDb = await createTestDb();
  auth.resolveAdminContext.mockResolvedValue({ db: testDb.db, secret: "test-secret-for-account-actions", clientIp: null, userAgent: null });
  chair = await addPerson("Akua Boateng", "akua@example.org", "super_admin");
  deputy = await addPerson("Esi Owusu", "esi@example.org", "super_admin");
  editor = await addPerson("Kofi Mensah", "kofi@example.org", "editor");
});

afterEach(async () => {
  vi.clearAllMocks();
  await testDb.close();
});

describe("changing roles and access", () => {
  it("refuses changes to the signed-in administrator's own account and records nothing", async () => {
    signedInAs(chair, "super_admin");

    const role = await changeAccountRole(form({ id: chair.id, role: "editor" }));
    const access = await changeAccountAccess(form({ id: chair.id, active: "false" }));

    expect(role).toEqual({ ok: false, message: OWN_ACCOUNT_MESSAGE });
    expect(access).toEqual({ ok: false, message: OWN_ACCOUNT_MESSAGE });
    expect(await stored(chair)).toMatchObject({ role: "super_admin", isActive: true });
    expect(await auditTrail()).toEqual([]);
  });

  it("keeps the last active super administrator, even against a request that started before a demotion", async () => {
    signedInAs(chair, "super_admin");
    expect(await changeAccountRole(form({ id: deputy.id, role: "content_admin" }))).toMatchObject({ ok: true });

    // The deputy's request was already under way with their old role.
    signedInAs(deputy, "super_admin");
    const demote = await changeAccountRole(form({ id: chair.id, role: "editor" }));
    const deactivate = await changeAccountAccess(form({ id: chair.id, active: "false" }));

    expect(demote).toEqual({ ok: false, message: LAST_SUPER_ADMIN_MESSAGE });
    expect(deactivate).toEqual({ ok: false, message: LAST_SUPER_ADMIN_MESSAGE });
    expect(await stored(chair)).toMatchObject({ role: "super_admin", isActive: true });
    expect((await auditTrail()).map((entry) => entry.action)).toEqual(["user.role"]);
  });

  it("deactivating someone signs them out everywhere and is audited under the person who did it", async () => {
    const now = new Date();
    await createSession(testDb.db, editor.id, { now });
    await createSession(testDb.db, editor.id, { now });
    signedInAs(chair, "super_admin");

    const result = await changeAccountAccess(form({ id: editor.id, active: "false" }));

    expect(result).toMatchObject({ ok: true });
    expect((await stored(editor)).isActive).toBe(false);
    expect(await sessionCount(editor)).toBe(0);
    expect(await auditTrail()).toEqual([
      { action: "user.deactivate", actorId: chair.id, entityId: editor.id, summary: "Deactivated kofi@example.org and signed them out" },
    ]);
  });

  it("says there is nothing to change, and records nothing, when the account already has that role", async () => {
    signedInAs(chair, "super_admin");

    const result = await changeAccountRole(form({ id: editor.id, role: "editor" }));

    expect(result).toEqual({ ok: true, message: "Nothing to change." });
    expect(await auditTrail()).toEqual([]);
  });

  it("refuses an editor who posts the action directly, and logs the attempt", async () => {
    signedInAs(editor, "editor");

    const result = await changeAccountRole(form({ id: editor.id, role: "super_admin" }));

    expect(result).toEqual({ ok: false, message: DENIED_MESSAGE });
    expect((await stored(editor)).role).toBe("editor");
    expect(await auditTrail()).toEqual([{ action: "auth.permission_denied", actorId: editor.id, entityId: "users:manage", summary: "Refused: users:manage" }]);
  });
});

describe("passwords", () => {
  it("gives someone a new one-time password, shown once and stored only as a hash, and signs them out", async () => {
    await createSession(testDb.db, editor.id, { now: new Date() });
    signedInAs(chair, "super_admin");

    const result = await resetAccountPassword(form({ id: editor.id }));

    expect(result.ok).toBe(true);
    const password = result.ok ? result.reveal?.value : undefined;
    expect(password).toEqual(expect.any(String));
    const row = await stored(editor);
    expect(row.mustChangePassword).toBe(true);
    expect(await verifyPassword(password!, row.passwordHash)).toBe(true);
    expect(await sessionCount(editor)).toBe(0);
    const trail = await auditTrail();
    expect(trail.map((entry) => entry.action)).toEqual(["user.password_reset"]);
    expect(trail[0]?.summary).not.toContain(password!);
  });

  it("sends administrators to the Account page for their own password", async () => {
    signedInAs(chair, "super_admin");

    const result = await resetAccountPassword(form({ id: chair.id }));

    expect(result).toEqual({ ok: false, message: "To change your own password, use the Account page." });
    expect(await auditTrail()).toEqual([]);
  });
});

describe("creating accounts", () => {
  it("creates an account on a one-time password and opens it", async () => {
    signedInAs(chair, "super_admin");

    const result = await createAccount(form({ name: "Ama Asante", email: "  Ama@Example.org ", role: "content_admin" }));

    const [row] = await testDb.db.select().from(users).where(eq(users.email, "ama@example.org"));
    expect(row).toMatchObject({ name: "Ama Asante", role: "content_admin", isActive: true, mustChangePassword: true });
    expect(result).toMatchObject({ ok: true, redirectTo: `/admin/users/${row!.id}`, reveal: { value: expect.any(String) } });
    const created = await testDb.db.select().from(auditLogs).where(and(eq(auditLogs.action, "user.create"), eq(auditLogs.entityId, row!.id)));
    expect(created).toHaveLength(1);
  });

  it("points a second account with the same email, in any case, at the email field", async () => {
    signedInAs(chair, "super_admin");

    const result = await createAccount(form({ name: "Someone Else", email: "KOFI@example.org", role: "editor" }));

    expect(result).toMatchObject({ ok: false, fieldErrors: { email: "An account already uses this email address." } });
    expect(await auditTrail()).toEqual([]);
  });
});
