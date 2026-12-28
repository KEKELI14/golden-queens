import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { academyApplications, users } from "@/db/schema";
import type { FormValues } from "../form-fields";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import { statusesFor, type ApplicationFilter, type ApplicationReview, type ApplicationStatus } from "./schema";

/*
 * Player applications for /admin. The list reads only what a reviewer needs to
 * pick an application; contact details are read on the detail page alone.
 * The keyed IP hash kept for abuse throttling is never read here.
 */

const listColumns = {
  id: academyApplications.id,
  reference: academyApplications.reference,
  status: academyApplications.status,
  firstName: academyApplications.firstName,
  lastName: academyApplications.lastName,
  dateOfBirth: academyApplications.dateOfBirth,
  area: academyApplications.area,
  preferredPosition: academyApplications.preferredPosition,
  consentGivenBy: academyApplications.consentGivenBy,
  createdAt: academyApplications.createdAt,
};

function selectList(db: Database, where: SQL | undefined, page: number) {
  return db
    .select(listColumns)
    .from(academyApplications)
    .where(where)
    .orderBy(desc(academyApplications.createdAt), asc(academyApplications.id))
    .limit(PAGE_SIZE)
    .offset(offsetFor(page));
}

export type ApplicationListRow = Awaited<ReturnType<typeof selectList>>[number];

function applicationSearch({ q, status }: ListParams<ApplicationFilter>): SQL | undefined {
  const statuses = statusesFor(status);
  const pattern = q ? containsPattern(q) : null;
  return and(
    statuses ? inArray(academyApplications.status, [...statuses]) : undefined,
    pattern
      ? or(
          ilike(academyApplications.reference, pattern),
          ilike(sql`${academyApplications.firstName} || ' ' || ${academyApplications.lastName}`, pattern),
          ilike(academyApplications.area, pattern),
        )
      : undefined,
  );
}

/** Newest first, so a reviewer starts with what has just arrived. */
export async function listAdminApplications(db: Database, params: ListParams<ApplicationFilter>): Promise<Page<ApplicationListRow>> {
  const where = applicationSearch(params);
  const [rows, [totals]] = await Promise.all([
    selectList(db, where, params.page),
    db.select({ total: count() }).from(academyApplications).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

const detailColumns = {
  ...listColumns,
  phone: academyApplications.phone,
  email: academyApplications.email,
  experienceLevel: academyApplications.experienceLevel,
  currentClub: academyApplications.currentClub,
  experience: academyApplications.experience,
  educationStatus: academyApplications.educationStatus,
  aboutPlayer: academyApplications.aboutPlayer,
  howHeard: academyApplications.howHeard,
  guardianName: academyApplications.guardianName,
  guardianRelationship: academyApplications.guardianRelationship,
  guardianPhone: academyApplications.guardianPhone,
  guardianEmail: academyApplications.guardianEmail,
  consentDataProcessing: academyApplications.consentDataProcessing,
  consentSafeguarding: academyApplications.consentSafeguarding,
  consentPhotography: academyApplications.consentPhotography,
  consentedAt: academyApplications.consentedAt,
  adminNotes: academyApplications.adminNotes,
  reviewedAt: academyApplications.reviewedAt,
  updatedAt: academyApplications.updatedAt,
  reviewerName: users.name,
};

function selectDetail(db: Database, id: string) {
  return db
    .select(detailColumns)
    .from(academyApplications)
    .leftJoin(users, eq(users.id, academyApplications.reviewedBy))
    .where(eq(academyApplications.id, id));
}

export type ApplicationDetail = Awaited<ReturnType<typeof selectDetail>>[number];

export async function getApplication(db: Database, id: string): Promise<ApplicationDetail | null> {
  const [row] = await selectDetail(db, id);
  return row ?? null;
}

export function applicationReviewValues(application: Pick<ApplicationDetail, "status" | "adminNotes">): FormValues {
  return { status: application.status, adminNotes: application.adminNotes ?? "" };
}

export interface ApplicationSummary {
  id: string;
  reference: string;
  status: ApplicationStatus;
  adminNotes: string | null;
}

/** Just enough to check and audit a change, without reading anyone's details. */
export async function getApplicationSummary(db: Database, id: string): Promise<ApplicationSummary | null> {
  const [row] = await db
    .select({ id: academyApplications.id, reference: academyApplications.reference, status: academyApplications.status, adminNotes: academyApplications.adminNotes })
    .from(academyApplications)
    .where(eq(academyApplications.id, id));
  return row ?? null;
}

export async function saveApplicationReview(
  db: Database,
  review: ApplicationReview,
  reviewerId: string,
  now: Date,
): Promise<boolean> {
  const updated = await db
    .update(academyApplications)
    .set({ status: review.status, adminNotes: review.adminNotes, reviewedBy: reviewerId, reviewedAt: now })
    .where(eq(academyApplications.id, review.id))
    .returning({ id: academyApplications.id });
  return updated.length > 0;
}

/** Erases an application for good, for a data-protection request. Returns its reference for the audit log. */
export async function eraseApplication(db: Database, id: string): Promise<{ id: string; reference: string } | null> {
  const [row] = await db
    .delete(academyApplications)
    .where(eq(academyApplications.id, id))
    .returning({ id: academyApplications.id, reference: academyApplications.reference });
  return row ?? null;
}
