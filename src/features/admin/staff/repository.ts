import { and, asc, count, eq, ilike, or, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { staff, type StaffMember } from "@/db/schema";
import type { ContentStatus } from "../content-status";
import type { FormValues } from "../form-fields";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import type { StaffValues } from "./schema";

export type StaffListRow = Pick<StaffMember, "id" | "slug" | "name" | "roleTitle" | "department" | "status" | "publicationConsent" | "isDemo" | "updatedAt">;

function staffSearch({ q, status }: ListParams<ContentStatus>): SQL | undefined {
  const pattern = containsPattern(q);
  return and(status ? eq(staff.status, status) : undefined, q ? or(ilike(staff.name, pattern), ilike(staff.roleTitle, pattern)) : undefined);
}

export async function listAdminStaff(db: Database, params: ListParams<ContentStatus>): Promise<Page<StaffListRow>> {
  const where = staffSearch(params);
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: staff.id,
        slug: staff.slug,
        name: staff.name,
        roleTitle: staff.roleTitle,
        department: staff.department,
        status: staff.status,
        publicationConsent: staff.publicationConsent,
        isDemo: staff.isDemo,
        updatedAt: staff.updatedAt,
      })
      .from(staff)
      .where(where)
      .orderBy(asc(staff.department), asc(staff.sortOrder), asc(staff.name), asc(staff.id))
      .limit(PAGE_SIZE)
      .offset(offsetFor(params.page)),
    db.select({ total: count() }).from(staff).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

export async function getStaffMember(db: Database, id: string): Promise<StaffMember | null> {
  const [row] = await db.select().from(staff).where(eq(staff.id, id));
  return row ?? null;
}

export function staffFormValues(member: StaffMember): FormValues {
  return {
    name: member.name,
    roleTitle: member.roleTitle,
    department: member.department,
    slug: member.slug,
    bio: member.bio,
    qualifications: member.qualifications.join("\n"),
    photoId: member.photoId,
    sortOrder: member.sortOrder,
    publicationConsent: member.publicationConsent,
    consentNote: member.consentNote,
  };
}

type StaffWrite = StaffValues & { consentRecordedAt: Date | null };

export async function insertStaffMember(db: Database, values: StaffWrite): Promise<StaffMember> {
  const [row] = await db
    .insert(staff)
    .values({ ...values, status: "draft" })
    .returning();
  return row!;
}

export async function updateStaffMember(db: Database, id: string, values: StaffWrite & { status?: ContentStatus }): Promise<StaffMember | null> {
  const [row] = await db.update(staff).set(values).where(eq(staff.id, id)).returning();
  return row ?? null;
}

export async function setStaffStatus(db: Database, id: string, update: { status: ContentStatus; publishedAt: Date | null }): Promise<void> {
  await db.update(staff).set(update).where(eq(staff.id, id));
}

export async function deleteStaffMember(db: Database, id: string): Promise<StaffMember | null> {
  const [row] = await db.delete(staff).where(eq(staff.id, id)).returning();
  return row ?? null;
}
