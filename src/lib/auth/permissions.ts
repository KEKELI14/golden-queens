import { userRole } from "@/db/schema/enums";

/*
 * Who may do what in /admin. This map is the single source of truth: every
 * admin page and server action checks it on the server, and the navigation
 * only uses it to hide links a role could not open anyway.
 */

export type Role = (typeof userRole.enumValues)[number];

export const ROLES: readonly Role[] = userRole.enumValues;

export const PERMISSIONS = [
  /** Create articles and edit them while they are drafts. */
  "news:write",
  /** Publish, unpublish, archive and delete articles; edit published ones; manage categories. */
  "news:publish",
  /** Players and technical staff, including publication consent. */
  "team:manage",
  /** Competitions, fixtures, results, match events and squads, league tables. */
  "fixtures:manage",
  /** Upload images, add videos and edit their details. */
  "media:upload",
  /** Delete media; create, publish and delete galleries. */
  "media:manage",
  /** The club history timeline. */
  "club:manage",
  /** Read academy applications (personal data, often of minors). */
  "applications:view",
  /** Change an application's status and notes. */
  "applications:manage",
  /** Permanently erase an application (data-protection requests). */
  "applications:delete",
  /** Read and manage partnership enquiries and contact messages. */
  "enquiries:manage",
  /** Read and manage newsletter subscribers. */
  "subscribers:manage",
  /** Contact details, social links and the map location. */
  "settings:manage",
  /** Administrator accounts. */
  "users:manage",
  /** The audit log. */
  "audit:view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const EDITOR: readonly Permission[] = ["news:write", "media:upload"];

const CONTENT_ADMIN: readonly Permission[] = [
  ...EDITOR,
  "news:publish",
  "team:manage",
  "fixtures:manage",
  "media:manage",
  "club:manage",
  "applications:view",
  "applications:manage",
  "enquiries:manage",
];

const ROLE_PERMISSIONS: Readonly<Record<Role, ReadonlySet<Permission>>> = {
  editor: new Set(EDITOR),
  content_admin: new Set(CONTENT_ADMIN),
  super_admin: new Set(PERMISSIONS),
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function permissionsFor(role: Role): readonly Permission[] {
  return PERMISSIONS.filter((permission) => can(role, permission));
}

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  super_admin: "Super administrator",
  content_admin: "Content administrator",
  editor: "Editor",
};

export const ROLE_DESCRIPTIONS: Readonly<Record<Role, string>> = {
  super_admin: "Everything, including accounts, site settings, subscribers and the audit log.",
  content_admin: "All club content, publishing, recruitment applications and enquiries.",
  editor: "Writes news drafts and uploads media. Cannot publish or see private submissions.",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
