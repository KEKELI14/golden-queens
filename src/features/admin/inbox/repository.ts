import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { contactMessages, partnershipEnquiries, users } from "@/db/schema";
import type { FormValues } from "../form-fields";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import { inboxStatusesFor, type InboxFilter, type InboxReview, type InboxStatus } from "./schema";

/*
 * Partnership enquiries and contact messages for /admin. Lists read only what
 * picking an item needs (no email or phone), and nothing here reads the keyed
 * IP hash kept for abuse throttling.
 */

export interface InboxSummary {
  id: string;
  reference: string;
  status: InboxStatus;
  adminNotes: string | null;
}

export interface Erased {
  id: string;
  reference: string;
}

export function inboxReviewValues(item: { status: InboxStatus; adminNotes: string | null }): FormValues {
  return { status: item.status, adminNotes: item.adminNotes ?? "" };
}

/* Partnership enquiries */

const enquiryListColumns = {
  id: partnershipEnquiries.id,
  reference: partnershipEnquiries.reference,
  status: partnershipEnquiries.status,
  partnerType: partnershipEnquiries.partnerType,
  organisation: partnershipEnquiries.organisation,
  contactName: partnershipEnquiries.contactName,
  interests: partnershipEnquiries.interests,
  createdAt: partnershipEnquiries.createdAt,
};

function enquirySearch({ q, status }: ListParams<InboxFilter>): SQL | undefined {
  const statuses = inboxStatusesFor(status);
  const pattern = q ? containsPattern(q) : null;
  return and(
    statuses ? inArray(partnershipEnquiries.status, [...statuses]) : undefined,
    pattern
      ? or(
          ilike(partnershipEnquiries.reference, pattern),
          ilike(partnershipEnquiries.organisation, pattern),
          ilike(partnershipEnquiries.contactName, pattern),
          ilike(partnershipEnquiries.email, pattern),
        )
      : undefined,
  );
}

function selectEnquiries(db: Database, where: SQL | undefined, page: number) {
  return db
    .select(enquiryListColumns)
    .from(partnershipEnquiries)
    .where(where)
    .orderBy(desc(partnershipEnquiries.createdAt), asc(partnershipEnquiries.id))
    .limit(PAGE_SIZE)
    .offset(offsetFor(page));
}

export type EnquiryListRow = Awaited<ReturnType<typeof selectEnquiries>>[number];

export async function listAdminEnquiries(db: Database, params: ListParams<InboxFilter>): Promise<Page<EnquiryListRow>> {
  const where = enquirySearch(params);
  const [rows, [totals]] = await Promise.all([
    selectEnquiries(db, where, params.page),
    db.select({ total: count() }).from(partnershipEnquiries).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

function selectEnquiry(db: Database, id: string) {
  return db
    .select({
      ...enquiryListColumns,
      roleTitle: partnershipEnquiries.roleTitle,
      email: partnershipEnquiries.email,
      phone: partnershipEnquiries.phone,
      website: partnershipEnquiries.website,
      message: partnershipEnquiries.message,
      adminNotes: partnershipEnquiries.adminNotes,
      updatedAt: partnershipEnquiries.updatedAt,
      handlerName: users.name,
    })
    .from(partnershipEnquiries)
    .leftJoin(users, eq(users.id, partnershipEnquiries.handledBy))
    .where(eq(partnershipEnquiries.id, id));
}

export type EnquiryDetail = Awaited<ReturnType<typeof selectEnquiry>>[number];

export async function getEnquiry(db: Database, id: string): Promise<EnquiryDetail | null> {
  const [row] = await selectEnquiry(db, id);
  return row ?? null;
}

export async function getEnquirySummary(db: Database, id: string): Promise<InboxSummary | null> {
  const [row] = await db
    .select({ id: partnershipEnquiries.id, reference: partnershipEnquiries.reference, status: partnershipEnquiries.status, adminNotes: partnershipEnquiries.adminNotes })
    .from(partnershipEnquiries)
    .where(eq(partnershipEnquiries.id, id));
  return row ?? null;
}

export async function saveEnquiryReview(db: Database, review: InboxReview, handlerId: string): Promise<boolean> {
  const updated = await db
    .update(partnershipEnquiries)
    .set({ status: review.status, adminNotes: review.adminNotes, handledBy: handlerId })
    .where(eq(partnershipEnquiries.id, review.id))
    .returning({ id: partnershipEnquiries.id });
  return updated.length > 0;
}

export async function eraseEnquiry(db: Database, id: string): Promise<Erased | null> {
  const [row] = await db
    .delete(partnershipEnquiries)
    .where(eq(partnershipEnquiries.id, id))
    .returning({ id: partnershipEnquiries.id, reference: partnershipEnquiries.reference });
  return row ?? null;
}

/* Contact messages */

const messageListColumns = {
  id: contactMessages.id,
  reference: contactMessages.reference,
  status: contactMessages.status,
  name: contactMessages.name,
  topic: contactMessages.topic,
  subject: contactMessages.subject,
  createdAt: contactMessages.createdAt,
};

function messageSearch({ q, status }: ListParams<InboxFilter>): SQL | undefined {
  const statuses = inboxStatusesFor(status);
  const pattern = q ? containsPattern(q) : null;
  return and(
    statuses ? inArray(contactMessages.status, [...statuses]) : undefined,
    pattern
      ? or(
          ilike(contactMessages.reference, pattern),
          ilike(contactMessages.name, pattern),
          ilike(contactMessages.email, pattern),
          ilike(contactMessages.subject, pattern),
        )
      : undefined,
  );
}

function selectMessages(db: Database, where: SQL | undefined, page: number) {
  return db
    .select(messageListColumns)
    .from(contactMessages)
    .where(where)
    .orderBy(desc(contactMessages.createdAt), asc(contactMessages.id))
    .limit(PAGE_SIZE)
    .offset(offsetFor(page));
}

export type MessageListRow = Awaited<ReturnType<typeof selectMessages>>[number];

export async function listAdminMessages(db: Database, params: ListParams<InboxFilter>): Promise<Page<MessageListRow>> {
  const where = messageSearch(params);
  const [rows, [totals]] = await Promise.all([
    selectMessages(db, where, params.page),
    db.select({ total: count() }).from(contactMessages).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

function selectMessage(db: Database, id: string) {
  return db
    .select({
      ...messageListColumns,
      email: contactMessages.email,
      phone: contactMessages.phone,
      message: contactMessages.message,
      adminNotes: contactMessages.adminNotes,
      updatedAt: contactMessages.updatedAt,
      handlerName: users.name,
    })
    .from(contactMessages)
    .leftJoin(users, eq(users.id, contactMessages.handledBy))
    .where(eq(contactMessages.id, id));
}

export type MessageDetail = Awaited<ReturnType<typeof selectMessage>>[number];

export async function getMessage(db: Database, id: string): Promise<MessageDetail | null> {
  const [row] = await selectMessage(db, id);
  return row ?? null;
}

export async function getMessageSummary(db: Database, id: string): Promise<InboxSummary | null> {
  const [row] = await db
    .select({ id: contactMessages.id, reference: contactMessages.reference, status: contactMessages.status, adminNotes: contactMessages.adminNotes })
    .from(contactMessages)
    .where(eq(contactMessages.id, id));
  return row ?? null;
}

export async function saveMessageReview(db: Database, review: InboxReview, handlerId: string): Promise<boolean> {
  const updated = await db
    .update(contactMessages)
    .set({ status: review.status, adminNotes: review.adminNotes, handledBy: handlerId })
    .where(eq(contactMessages.id, review.id))
    .returning({ id: contactMessages.id });
  return updated.length > 0;
}

export async function eraseMessage(db: Database, id: string): Promise<Erased | null> {
  const [row] = await db
    .delete(contactMessages)
    .where(eq(contactMessages.id, id))
    .returning({ id: contactMessages.id, reference: contactMessages.reference });
  return row ?? null;
}
