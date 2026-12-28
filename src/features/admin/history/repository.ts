import { and, asc, count, desc, eq, ilike, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { clubMilestones, type ClubMilestone } from "@/db/schema";
import type { ContentStatus, StatusUpdate } from "../content-status";
import type { FormValues } from "../form-fields";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import type { MilestoneValues } from "./schema";

function milestoneSearch({ q, status }: ListParams<ContentStatus>): SQL | undefined {
  return and(status ? eq(clubMilestones.status, status) : undefined, q ? ilike(clubMilestones.title, containsPattern(q)) : undefined);
}

/** Milestones newest first, as an editor works back through the timeline. */
export async function listAdminMilestones(db: Database, params: ListParams<ContentStatus>): Promise<Page<ClubMilestone>> {
  const where = milestoneSearch(params);
  const [rows, [totals]] = await Promise.all([
    db
      .select()
      .from(clubMilestones)
      .where(where)
      .orderBy(desc(clubMilestones.year), sql`${clubMilestones.month} DESC NULLS LAST`, desc(clubMilestones.sortOrder), asc(clubMilestones.id))
      .limit(PAGE_SIZE)
      .offset(offsetFor(params.page)),
    db.select({ total: count() }).from(clubMilestones).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

export async function getMilestone(db: Database, id: string): Promise<ClubMilestone | null> {
  const [row] = await db.select().from(clubMilestones).where(eq(clubMilestones.id, id));
  return row ?? null;
}

export function milestoneFormValues(milestone: ClubMilestone): FormValues {
  return { year: milestone.year, month: milestone.month, title: milestone.title, summary: milestone.summary, sortOrder: milestone.sortOrder };
}

export async function insertMilestone(db: Database, values: MilestoneValues): Promise<ClubMilestone> {
  const [row] = await db
    .insert(clubMilestones)
    .values({ ...values, status: "draft" })
    .returning();
  return row!;
}

export async function updateMilestone(db: Database, id: string, values: MilestoneValues): Promise<ClubMilestone | null> {
  const [row] = await db.update(clubMilestones).set(values).where(eq(clubMilestones.id, id)).returning();
  return row ?? null;
}

export async function setMilestoneStatus(db: Database, id: string, update: StatusUpdate): Promise<void> {
  await db.update(clubMilestones).set(update).where(eq(clubMilestones.id, id));
}

export async function deleteMilestone(db: Database, id: string): Promise<ClubMilestone | null> {
  const [row] = await db.delete(clubMilestones).where(eq(clubMilestones.id, id)).returning();
  return row ?? null;
}
