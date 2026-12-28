import { and, count, desc, eq, ilike, like, or, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { auditLogs, users } from "@/db/schema";
import { containsPattern, escapeLike, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import { AUDIT_AREAS, type AuditArea } from "./schema";

/* The audit log for /admin/audit, newest first. The IP hash and metadata are never read. */

export type AuditQuery = ListParams<AuditArea> & {
  /** Entries by this account, and failed sign-ins against it. */
  account: string | null;
};

const entryColumns = {
  id: auditLogs.id,
  createdAt: auditLogs.createdAt,
  actorId: auditLogs.actorId,
  actorEmail: auditLogs.actorEmail,
  actorName: users.name,
  action: auditLogs.action,
  entityType: auditLogs.entityType,
  entityId: auditLogs.entityId,
  summary: auditLogs.summary,
};

function areaCondition(area: AuditArea): SQL | undefined {
  return or(...AUDIT_AREAS[area].prefixes.map((prefix) => like(auditLogs.action, `${escapeLike(prefix)}.%`)));
}

function auditSearch({ q, status, account }: AuditQuery): SQL | undefined {
  const pattern = q ? containsPattern(q) : null;
  return and(
    status ? areaCondition(status) : undefined,
    account ? or(eq(auditLogs.actorId, account), and(eq(auditLogs.entityType, "user"), eq(auditLogs.entityId, account))) : undefined,
    pattern ? or(ilike(auditLogs.summary, pattern), ilike(auditLogs.actorEmail, pattern), ilike(auditLogs.action, pattern)) : undefined,
  );
}

function selectEntries(db: Database, where: SQL | undefined, page: number) {
  return db
    .select(entryColumns)
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorId))
    .where(where)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(PAGE_SIZE)
    .offset(offsetFor(page));
}

export type AuditRow = Awaited<ReturnType<typeof selectEntries>>[number];

export async function listAuditEntries(db: Database, query: AuditQuery): Promise<Page<AuditRow>> {
  const where = auditSearch(query);
  const [rows, [totals]] = await Promise.all([selectEntries(db, where, query.page), db.select({ total: count() }).from(auditLogs).where(where)]);
  const total = totals?.total ?? 0;
  return { rows, total, page: query.page, pageCount: pageCount(total) };
}
