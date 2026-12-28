"use server";

import { generateTemporaryPassword, hashPassword } from "@/lib/auth/password";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { revokeUserSessions } from "@/lib/auth/session-store";
import { actionFail, actionOk, actionOkWithReveal, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import { clearLockout, getAccount, insertAccount, lockAccountForChange, setAccountActive, setAccountRole, setOneTimePassword } from "./repository";
import {
  accessChangeSchema,
  LAST_SUPER_ADMIN_MESSAGE,
  newAccountSchema,
  ONE_TIME_PASSWORD_NOTE,
  OWN_ACCOUNT_MESSAGE,
  removesLastSuperAdmin,
  roleChangeSchema,
} from "./schema";

/*
 * Account changes. Each is audited; a deactivated account or a reset password
 * signs that person out everywhere at once. One-time passwords are returned
 * once for display and only ever stored as a hash. Nobody changes their own
 * role, access or password from here.
 */

const OWN_PASSWORD_MESSAGE = "To change your own password, use the Account page.";

/** What a locked role or access change decided. */
type ChangeOutcome = { kind: "not_found" } | { kind: "unchanged" } | { kind: "last_super_admin" } | { kind: "changed"; name: string };

function changeResult(outcome: ChangeOutcome, success: (name: string) => string): ActionResult {
  switch (outcome.kind) {
    case "not_found":
      return actionFail(NOT_FOUND_MESSAGE);
    case "unchanged":
      return actionOk("Nothing to change.");
    case "last_super_admin":
      return actionFail(LAST_SUPER_ADMIN_MESSAGE);
    case "changed":
      return actionOk(success(outcome.name));
  }
}

export async function createAccount(formData: FormData): Promise<ActionResult> {
  return runAdminAction("users:manage", async (context) => {
    const parsed = parseForm(newAccountSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const account = parsed.data;

    const password = generateTemporaryPassword();
    const passwordHash = await hashPassword(password);
    const created = await context.db.transaction(async (tx) => {
      const row = await insertAccount(tx, account, passwordHash);
      await context.audit({ action: "user.create", entityType: "user", entityId: row.id, summary: `Created ${ROLE_LABELS[account.role]} account for ${account.email}` }, tx);
      return row;
    });
    return actionOkWithReveal(
      "Account created.",
      { title: `One-time password for ${account.name}`, value: password, note: `They sign in at /admin/login with ${account.email}. ${ONE_TIME_PASSWORD_NOTE}` },
      `/admin/users/${created.id}`,
    );
  });
}

export async function changeAccountRole(formData: FormData): Promise<ActionResult> {
  return runAdminAction("users:manage", async (context) => {
    const parsed = parseForm(roleChangeSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, role } = parsed.data;
    if (id === context.session.user.id) return actionFail(OWN_ACCOUNT_MESSAGE);

    const outcome = await context.db.transaction(async (tx): Promise<ChangeOutcome> => {
      const locked = await lockAccountForChange(tx, id);
      if (!locked) return { kind: "not_found" };
      const { account, activeSuperAdmins } = locked;
      if (account.role === role) return { kind: "unchanged" };
      if (removesLastSuperAdmin(account, { role, isActive: account.isActive }, activeSuperAdmins)) return { kind: "last_super_admin" };
      await setAccountRole(tx, id, role);
      await context.audit({ action: "user.role", entityType: "user", entityId: id, summary: `${account.email}: ${ROLE_LABELS[account.role]} to ${ROLE_LABELS[role]}` }, tx);
      return { kind: "changed", name: account.name };
    });
    return changeResult(outcome, (name) => `${name} is now a ${ROLE_LABELS[role].toLowerCase()}. It applies from their next click.`);
  });
}

export async function changeAccountAccess(formData: FormData): Promise<ActionResult> {
  return runAdminAction("users:manage", async (context) => {
    const parsed = parseForm(accessChangeSchema, formData);
    if (!parsed.ok) return actionFail("That change was not understood. Reload the page and try again.");
    const { id, active } = parsed.data;
    if (id === context.session.user.id) return actionFail(OWN_ACCOUNT_MESSAGE);

    const outcome = await context.db.transaction(async (tx): Promise<ChangeOutcome> => {
      const locked = await lockAccountForChange(tx, id);
      if (!locked) return { kind: "not_found" };
      const { account, activeSuperAdmins } = locked;
      if (account.isActive === active) return { kind: "unchanged" };
      if (removesLastSuperAdmin(account, { role: account.role, isActive: active }, activeSuperAdmins)) return { kind: "last_super_admin" };
      await setAccountActive(tx, id, active);
      if (!active) await revokeUserSessions(tx, id);
      await context.audit(
        active
          ? { action: "user.reactivate", entityType: "user", entityId: id, summary: `Reactivated ${account.email}` }
          : { action: "user.deactivate", entityType: "user", entityId: id, summary: `Deactivated ${account.email} and signed them out` },
        tx,
      );
      return { kind: "changed", name: account.name };
    });
    return changeResult(outcome, (name) => (active ? `${name} can sign in again.` : `${name} is deactivated and has been signed out everywhere.`));
  });
}

export async function resetAccountPassword(formData: FormData): Promise<ActionResult> {
  return runAdminAction("users:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);
    if (parsed.data.id === context.session.user.id) return actionFail(OWN_PASSWORD_MESSAGE);

    const account = await getAccount(context.db, parsed.data.id);
    if (!account) return actionFail(NOT_FOUND_MESSAGE);

    const password = generateTemporaryPassword();
    const passwordHash = await hashPassword(password);
    await context.db.transaction(async (tx) => {
      await setOneTimePassword(tx, account.id, passwordHash);
      await revokeUserSessions(tx, account.id);
      await context.audit({ action: "user.password_reset", entityType: "user", entityId: account.id, summary: `Reset the password for ${account.email}; all sessions signed out` }, tx);
    });
    const inactiveNote = account.isActive ? "" : " The account is deactivated: reactivate it before they can sign in.";
    return actionOkWithReveal("Password reset. They have been signed out everywhere.", {
      title: `New one-time password for ${account.name}`,
      value: password,
      note: `${ONE_TIME_PASSWORD_NOTE}${inactiveNote}`,
    });
  });
}

export async function unlockAccount(formData: FormData): Promise<ActionResult> {
  return runAdminAction("users:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const account = await getAccount(context.db, parsed.data.id);
    if (!account) return actionFail(NOT_FOUND_MESSAGE);
    if (!account.lockedUntil && account.failedLoginCount === 0) return actionOk("Nothing to change.");

    await context.db.transaction(async (tx) => {
      await clearLockout(tx, account.id);
      await context.audit({ action: "user.unlock", entityType: "user", entityId: account.id, summary: `Cleared failed sign-ins for ${account.email}` }, tx);
    });
    return actionOk(`${account.name} can try signing in again.`);
  });
}
