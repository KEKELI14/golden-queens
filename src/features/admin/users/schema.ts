import { z } from "zod";
import { userRole } from "@/db/schema";
import { ROLE_LABELS, type Role } from "@/lib/auth/permissions";
import { optionsFrom, type FormItem } from "../form-fields";
import { choice, requiredId, requiredLine } from "../form-input";

/*
 * Administrator accounts. New accounts and password resets get a one-time
 * password that is shown once and must be changed at first sign-in. There
 * must always be at least one active super administrator, and nobody can
 * change their own role or access from here.
 */

const ROLE_VALUES = userRole.enumValues;

export const ROLE_DESCRIPTIONS: Readonly<Record<Role, string>> = {
  editor: "Writes news drafts and uploads photos. Cannot publish or see anyone's personal details.",
  content_admin: "Publishes news and runs players, staff, fixtures, media, galleries, club history, player applications and enquiries.",
  super_admin: "Everything, including accounts, site settings, the newsletter list, erasing applications and the audit log.",
};

const ROLE_OPTIONS = optionsFrom(ROLE_LABELS);
const ROLE_HINT = ROLE_VALUES.map((role) => `${ROLE_LABELS[role]}: ${ROLE_DESCRIPTIONS[role]}`).join(" ");

export const MAX_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;

export const newAccountSchema = z.object({
  name: requiredLine("Enter the person's name, as other administrators will see it.", MAX_NAME_LENGTH),
  email: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
    z.email("Enter their email address, like name@example.org.").max(MAX_EMAIL_LENGTH),
  ),
  role: choice(ROLE_VALUES, "Choose a role."),
});

export type NewAccount = z.output<typeof newAccountSchema>;

export const roleChangeSchema = z.object({
  id: requiredId("This account could not be found. Reload the page and try again."),
  role: choice(ROLE_VALUES, "Choose a role."),
});

export const accessChangeSchema = z.object({
  id: requiredId("This account could not be found. Reload the page and try again."),
  active: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const NEW_ACCOUNT_ITEMS: FormItem[] = [
  { kind: "text", name: "name", label: "Name", required: true, maxLength: MAX_NAME_LENGTH, width: "half", autoComplete: "off" },
  { kind: "text", inputType: "email", name: "email", label: "Email address", required: true, maxLength: MAX_EMAIL_LENGTH, width: "half", autoComplete: "off" },
  { kind: "select", name: "role", label: "Role", required: true, options: ROLE_OPTIONS, placeholder: "Choose a role", hint: ROLE_HINT },
];

export const ROLE_CHANGE_ITEMS: FormItem[] = [
  { kind: "select", name: "role", label: "Role", required: true, options: ROLE_OPTIONS, placeholder: "Choose a role", hint: ROLE_HINT },
];

export interface AccountAccess {
  role: Role;
  isActive: boolean;
}

/** True when moving an account from `before` to `after` would leave no active super administrator. */
export function removesLastSuperAdmin(before: AccountAccess, after: AccountAccess, activeSuperAdmins: number): boolean {
  const countedBefore = before.isActive && before.role === "super_admin";
  const countedAfter = after.isActive && after.role === "super_admin";
  return countedBefore && !countedAfter && activeSuperAdmins <= 1;
}

export const LAST_SUPER_ADMIN_MESSAGE = "This is the only active super administrator. Give another account that role first, so someone can still manage accounts.";
export const OWN_ACCOUNT_MESSAGE = "You cannot change your own role or access. Ask another super administrator.";

export type AccountState = "active" | "deactivated" | "locked" | "awaiting_first_sign_in" | "must_change_password";

export const ACCOUNT_STATE_LABELS: Readonly<Record<AccountState, string>> = {
  active: "Active",
  deactivated: "Deactivated",
  locked: "Locked after failed sign-ins",
  awaiting_first_sign_in: "Not signed in yet",
  must_change_password: "Waiting for a new password",
};

export const ACCOUNT_STATE_TONES: Readonly<Record<AccountState, "success" | "neutral" | "danger" | "warning" | "info">> = {
  active: "success",
  deactivated: "neutral",
  locked: "danger",
  awaiting_first_sign_in: "info",
  must_change_password: "warning",
};

export function accountState(
  account: { isActive: boolean; lockedUntil: Date | null; mustChangePassword: boolean; lastLoginAt: Date | null },
  now: Date,
): AccountState {
  if (!account.isActive) return "deactivated";
  if (account.lockedUntil && account.lockedUntil > now) return "locked";
  if (account.mustChangePassword) return account.lastLoginAt ? "must_change_password" : "awaiting_first_sign_in";
  return "active";
}

export const ONE_TIME_PASSWORD_NOTE =
  "Give it to them in person or by phone, not by email or chat. It works once: when they sign in they choose their own password. It is not stored anywhere readable and cannot be shown again. If it is lost, reset the password.";
