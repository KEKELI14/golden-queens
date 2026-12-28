import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { academyApplications, articles, auditLogs, contactMessages, fixtures, partnershipEnquiries, players } from "@/db/schema";
import { PENDING_APPLICATION_STATUSES } from "../applications/schema";

/*
 * The admin dashboard: real counts straight from the database, nothing
 * estimated or invented. Private totals are only read for roles allowed to
 * see them.
 */

const LIST_LIMIT = 5;
const ACTIVITY_LIMIT = 8;

export interface DashboardFixture {
  id: string;
  opponentName: string;
  kickoffAt: Date;
  kickoffTimeTbc: boolean;
  venueSide: "home" | "away" | "neutral";
  publishStatus: "draft" | "published" | "archived";
  goalsFor: number | null;
  goalsAgainst: number | null;
  isDemo: boolean;
}

export interface DashboardActivity {
  id: number;
  action: string;
  summary: string | null;
  actorEmail: string | null;
  createdAt: Date;
}

export interface DashboardData {
  articles: { published: number; drafts: number };
  squad: { published: number; total: number };
  upcoming: DashboardFixture[];
  results: DashboardFixture[];
  applications: { pending: number; total: number } | null;
  inbox: { enquiries: number; messages: number } | null;
  activity: DashboardActivity[];
}

export interface DashboardOptions {
  now: Date;
  includeApplications: boolean;
  includeInbox: boolean;
  /** Everyone's activity for those who may read the audit log; otherwise only the viewer's own. */
  activityActorId: string | null;
}

const countAll = () => sql<number>`count(*)`.mapWith(Number);
const countWhere = (condition: ReturnType<typeof sql>) => sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

const fixtureColumns = {
  id: fixtures.id,
  opponentName: fixtures.opponentName,
  kickoffAt: fixtures.kickoffAt,
  kickoffTimeTbc: fixtures.kickoffTimeTbc,
  venueSide: fixtures.venueSide,
  publishStatus: fixtures.publishStatus,
  goalsFor: fixtures.goalsFor,
  goalsAgainst: fixtures.goalsAgainst,
  isDemo: fixtures.isDemo,
};

async function readApplications(db: Database) {
  const pending = inArray(academyApplications.status, [...PENDING_APPLICATION_STATUSES]);
  const [row] = await db.select({ pending: countWhere(sql`${pending}`), total: countAll() }).from(academyApplications);
  return { pending: row?.pending ?? 0, total: row?.total ?? 0 };
}

async function readInbox(db: Database) {
  const [[enquiries], [messages]] = await Promise.all([
    db.select({ value: countAll() }).from(partnershipEnquiries).where(eq(partnershipEnquiries.status, "new")),
    db.select({ value: countAll() }).from(contactMessages).where(eq(contactMessages.status, "new")),
  ]);
  return { enquiries: enquiries?.value ?? 0, messages: messages?.value ?? 0 };
}

export async function loadDashboard(db: Database, options: DashboardOptions): Promise<DashboardData> {
  const activityQuery = db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      summary: auditLogs.summary,
      actorEmail: auditLogs.actorEmail,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(options.activityActorId ? eq(auditLogs.actorId, options.activityActorId) : undefined)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(ACTIVITY_LIMIT);

  const [[articleCounts], [squadCounts], upcoming, results, applications, inbox, activity] = await Promise.all([
    db
      .select({
        published: countWhere(sql`${articles.status} = 'published'`),
        drafts: countWhere(sql`${articles.status} = 'draft'`),
      })
      .from(articles),
    db
      .select({
        published: countWhere(sql`${players.status} = 'published'`),
        total: countWhere(sql`${players.status} <> 'archived'`),
      })
      .from(players),
    db
      .select(fixtureColumns)
      .from(fixtures)
      .where(and(eq(fixtures.status, "scheduled"), gte(fixtures.kickoffAt, options.now)))
      .orderBy(asc(fixtures.kickoffAt))
      .limit(LIST_LIMIT),
    db
      .select(fixtureColumns)
      .from(fixtures)
      .where(eq(fixtures.status, "completed"))
      .orderBy(desc(fixtures.kickoffAt))
      .limit(LIST_LIMIT),
    options.includeApplications ? readApplications(db) : Promise.resolve(null),
    options.includeInbox ? readInbox(db) : Promise.resolve(null),
    activityQuery,
  ]);

  return {
    articles: { published: articleCounts?.published ?? 0, drafts: articleCounts?.drafts ?? 0 },
    squad: { published: squadCounts?.published ?? 0, total: squadCounts?.total ?? 0 },
    upcoming,
    results,
    applications,
    inbox,
    activity,
  };
}
