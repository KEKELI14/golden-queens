import { and, asc, desc, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { users } from "@/db/schema";
import type { Role } from "@/lib/auth/permissions";
import type { NewAccount } from "./schema";

/* Password hashes are never read here. */

const accountColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  isActive: users.isActive,
  mustChangePassword: users.mustChangePassword,
  failedLoginCount: users.failedLoginCount,
  lockedUntil: users.lockedUntil,
  lastLoginAt: users.lastLoginAt,
  passwordChangedAt: users.passwordChangedAt,
  createdAt: users.createdAt,
};

function selectAccounts(db: Database) {
  return db.select(accountColumns).from(users);
}

export type AccountRow = Awaited<ReturnType<typeof selectAccounts>>[number];

/** Every account, active ones first. A club has a handful, so there is no paging. */
export async function listAccounts(db: Database): Promise<AccountRow[]> {
  return selectAccounts(db).orderBy(desc(users.isActive), asc(users.name), asc(users.email));
}

export async function getAccount(db: Database, id: string): Promise<AccountRow | null> {
  const [row] = await selectAccounts(db).where(eq(users.id, id));
  return row ?? null;
}

/**
 * The number of active super administrators, with their rows locked until the
 * transaction ends, so two changes made at once cannot both remove the last one.
 * Rows are locked in id order, so concurrent callers queue instead of deadlocking.
 */
export async function lockActiveSuperAdmins(db: Database): Promise<number> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "super_admin"), eq(users.isActive, true)))
    .orderBy(asc(users.id))
    .for("update");
  return rows.length;
}

/**
 * For a role or access change: locks the active super administrators, then the
 * account itself, and reads the account as it is now, so the change is checked
 * against current values rather than what the page showed. Always in this order.
 */
export async function lockAccountForChange(db: Database, id: string): Promise<{ account: AccountRow; activeSuperAdmins: number } | null> {
  const activeSuperAdmins = await lockActiveSuperAdmins(db);
  const [account] = await selectAccounts(db).where(eq(users.id, id)).for("update");
  return account ? { account, activeSuperAdmins } : null;
}

export async function insertAccount(db: Database, account: NewAccount, passwordHash: string): Promise<{ id: string }> {
  const [row] = await db
    .insert(users)
    .values({ ...account, passwordHash, mustChangePassword: true })
    .returning({ id: users.id });
  return row!;
}

export async function setAccountRole(db: Database, id: string, role: Role): Promise<void> {
  await db.update(users).set({ role }).where(eq(users.id, id));
}

export async function setAccountActive(db: Database, id: string, isActive: boolean): Promise<void> {
  await db.update(users).set({ isActive }).where(eq(users.id, id));
}

/** A new one-time password: the old one stops working and any lockout is cleared. */
export async function setOneTimePassword(db: Database, id: string, passwordHash: string): Promise<void> {
  await db.update(users).set({ passwordHash, mustChangePassword: true, failedLoginCount: 0, lockedUntil: null }).where(eq(users.id, id));
}

export async function clearLockout(db: Database, id: string): Promise<void> {
  await db.update(users).set({ failedLoginCount: 0, lockedUntil: null }).where(eq(users.id, id));
}
