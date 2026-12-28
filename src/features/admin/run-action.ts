import "server-only";
import { refresh, updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { Database } from "@/db/client";
import { describeDbError, pgErrorInfo } from "@/db/errors";
import { recordAudit, type AuditActor, type AuditEntry } from "@/lib/audit/audit";
import { getAdminSession, resolveAdminContext } from "@/lib/auth/dal";
import { can, type Permission } from "@/lib/auth/permissions";
import type { ValidSession } from "@/lib/auth/session-store";
import type { CacheTag } from "@/lib/cache-tags";
import { hashIp } from "@/lib/security/crypto";
import { actionFail, CHECK_FIELDS_MESSAGE, type ActionResult } from "./action-result";

/*
 * The one door every admin server action goes through. Server actions are
 * public HTTP endpoints, so each call is authenticated and authorised here
 * on the server, whatever the page that showed the button allowed.
 */

export interface AdminActionContext {
  db: Database;
  session: ValidSession;
  actor: AuditActor;
  now: Date;
  can: (permission: Permission) => boolean;
  /** Records an audit entry. Pass the transaction when the change runs in one, so both commit or neither does. */
  audit: (entry: Omit<AuditEntry, "actor" | "ipHash">, db?: Database) => Promise<void>;
  /** Expires the public caches a change affects, so visitors see it straight away. */
  refresh: (...tags: CacheTag[]) => void;
}

export const SIGNED_OUT_MESSAGE =
  "Your session has ended, so nothing was saved. Sign in again in a new tab, then come back and try once more.";
export const DENIED_MESSAGE = "Your role does not allow that. Ask a super administrator if you need it.";
const UNAVAILABLE_MESSAGE = "The admin area is not connected to its database on this server, so nothing was saved.";
const SERVER_ERROR_MESSAGE =
  "Something went wrong on the server, so nothing was saved. Try again; if it keeps happening, tell the site administrator.";

/** Unique rules whose breach is best explained beside the field that caused it. */
const FIELD_CONSTRAINTS: Readonly<Record<string, { field: string; message: string }>> = {
  competition_standings_team_key: { field: "teamName", message: "This team is already in the table. Edit its row instead." },
  competition_standings_club_key: { field: "isGoldenQueens", message: "Another row is already marked as Golden Queens." },
  fixture_squad_members_player_key: { field: "playerId", message: "She is already in this matchday squad." },
  fixture_squad_members_captain_key: { field: "isCaptain", message: "This squad already has a captain. Use Make captain on her row instead." },
  users_email_key: { field: "email", message: "An account already uses this email address." },
};

/** A plain-language result for the database rules a change can break, or null for any other error. */
export function constraintResult(error: unknown): ActionResult | null {
  const info = pgErrorInfo(error);
  if (!info) return null;
  const known = info.constraint ? FIELD_CONSTRAINTS[info.constraint] : undefined;
  if (known && info.code === "23505") return actionFail(CHECK_FIELDS_MESSAGE, { [known.field]: known.message });
  if (info.code === "23505" && info.constraint?.endsWith("_slug_key")) {
    return actionFail(CHECK_FIELDS_MESSAGE, { slug: "Another item already uses this slug. Choose a different one." });
  }
  if (info.code === "23505") return actionFail("That would duplicate something that already exists, so nothing was saved.");
  if (info.code === "23503") return actionFail("Something this links to no longer exists. Reload the page and try again.");
  if (info.code === "23514") {
    return actionFail(`That change breaks one of the site's data rules (${info.constraint ?? "a check"}), so nothing was saved.`);
  }
  return null;
}

export interface RunOptions {
  /** Only the password change itself may run while an account still has its one-time password. */
  allowPendingPassword?: boolean;
}

export async function runAdminAction(
  permission: Permission | null,
  run: (context: AdminActionContext) => Promise<ActionResult>,
  options: RunOptions = {},
): Promise<ActionResult> {
  const server = await resolveAdminContext();
  if (!server) return actionFail(UNAVAILABLE_MESSAGE);

  const session = await getAdminSession();
  if (!session) return actionFail(SIGNED_OUT_MESSAGE);

  const now = new Date();
  const actor: AuditActor = { id: session.user.id, email: session.user.email };
  const ipHash = server.clientIp ? hashIp(server.secret, server.clientIp, now) : null;
  const audit: AdminActionContext["audit"] = (entry, db = server.db) => recordAudit(db, { ...entry, actor, ipHash });

  if (session.user.mustChangePassword && !options.allowPendingPassword) {
    return actionFail("Set your own password before making changes.");
  }

  if (permission && !can(session.user.role, permission)) {
    await audit({ action: "auth.permission_denied", entityType: "permission", entityId: permission, summary: `Refused: ${permission}` });
    return actionFail(DENIED_MESSAGE);
  }

  const context: AdminActionContext = {
    db: server.db,
    session,
    actor,
    now,
    can: (needed) => can(session.user.role, needed),
    audit,
    refresh: (...tags) => {
      for (const tag of new Set(tags)) updateTag(tag);
    },
  };

  try {
    const result = await run(context);
    // Re-render the admin page that sent the action, so lists and headers show what was just saved.
    if (result.ok) refresh();
    return result;
  } catch (error) {
    unstable_rethrow(error);
    const known = constraintResult(error);
    if (known) return known;
    console.error("[admin] action failed", describeDbError(error));
    return actionFail(SERVER_ERROR_MESSAGE);
  }
}
