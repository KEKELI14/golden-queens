import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { newsletterSubscribers } from "@/db/schema";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import type { ExportRow, SubscriberStatus } from "./schema";

/*
 * Newsletter subscribers for /admin. Confirmation token hashes and the keyed
 * IP hash are never read here.
 */

const listColumns = {
  id: newsletterSubscribers.id,
  email: newsletterSubscribers.email,
  firstName: newsletterSubscribers.firstName,
  status: newsletterSubscribers.status,
  source: newsletterSubscribers.source,
  createdAt: newsletterSubscribers.createdAt,
  confirmedAt: newsletterSubscribers.confirmedAt,
  unsubscribedAt: newsletterSubscribers.unsubscribedAt,
};

function subscriberSearch({ q, status }: ListParams<SubscriberStatus>): SQL | undefined {
  const pattern = q ? containsPattern(q) : null;
  return and(
    status ? eq(newsletterSubscribers.status, status) : undefined,
    pattern ? or(ilike(newsletterSubscribers.email, pattern), ilike(newsletterSubscribers.firstName, pattern)) : undefined,
  );
}

function selectSubscribers(db: Database, where: SQL | undefined, page: number) {
  return db
    .select(listColumns)
    .from(newsletterSubscribers)
    .where(where)
    .orderBy(desc(newsletterSubscribers.createdAt), asc(newsletterSubscribers.id))
    .limit(PAGE_SIZE)
    .offset(offsetFor(page));
}

export type SubscriberRow = Awaited<ReturnType<typeof selectSubscribers>>[number];

export async function listAdminSubscribers(db: Database, params: ListParams<SubscriberStatus>): Promise<Page<SubscriberRow>> {
  const where = subscriberSearch(params);
  const [rows, [totals]] = await Promise.all([
    selectSubscribers(db, where, params.page),
    db.select({ total: count() }).from(newsletterSubscribers).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

export type SubscriberCounts = Readonly<Record<SubscriberStatus, number>>;

export async function subscriberCounts(db: Database): Promise<SubscriberCounts> {
  const rows = await db
    .select({ status: newsletterSubscribers.status, total: sql<number>`count(*)::int` })
    .from(newsletterSubscribers)
    .groupBy(newsletterSubscribers.status);
  const counts = { pending: 0, confirmed: 0, unsubscribed: 0 };
  for (const row of rows) counts[row.status] = row.total;
  return counts;
}

/** Everyone who confirmed and has not left, oldest first: what the club may email. */
export async function listConfirmedSubscribers(db: Database): Promise<ExportRow[]> {
  return db
    .select({ email: newsletterSubscribers.email, firstName: newsletterSubscribers.firstName, confirmedAt: newsletterSubscribers.confirmedAt })
    .from(newsletterSubscribers)
    .where(eq(newsletterSubscribers.status, "confirmed"))
    .orderBy(asc(newsletterSubscribers.confirmedAt), asc(newsletterSubscribers.email));
}

export async function eraseSubscriber(db: Database, id: string): Promise<{ id: string } | null> {
  const [row] = await db.delete(newsletterSubscribers).where(eq(newsletterSubscribers.id, id)).returning({ id: newsletterSubscribers.id });
  return row ?? null;
}
