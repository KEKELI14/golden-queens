import type { Database } from "@/db/client";
import { auditLogs } from "@/db/schema";

/*
 * The administrative history. Entries are append-only (a database trigger
 * rejects edits and deletions). Summaries name content by its title or a
 * reference, never by an applicant's or subscriber's personal details.
 */

export interface AuditActor {
  id: string;
  email: string;
}

export interface AuditEntry {
  actor: AuditActor | null;
  /** "<entity>.<verb>", e.g. "article.publish", "auth.login_failed". */
  action: string;
  entityType: string;
  entityId?: string | null;
  summary?: string | null;
  metadata?: Record<string, unknown> | null;
  /** Daily-rotating keyed hash of the client IP, never the IP itself. */
  ipHash?: string | null;
}

const MAX_SUMMARY_LENGTH = 300;

function clip(value: string | null | undefined): string | null {
  if (!value) return null;
  return value.length > MAX_SUMMARY_LENGTH ? `${value.slice(0, MAX_SUMMARY_LENGTH - 1)}…` : value;
}

/** Records one entry. Pass the transaction when the change itself runs in one, so both commit or neither does. */
export async function recordAudit(db: Database, entry: AuditEntry): Promise<void> {
  await db.insert(auditLogs).values({
    actorId: entry.actor?.id ?? null,
    actorEmail: entry.actor?.email ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    summary: clip(entry.summary),
    metadata: entry.metadata ?? null,
    ipHash: entry.ipHash ?? null,
  });
}
