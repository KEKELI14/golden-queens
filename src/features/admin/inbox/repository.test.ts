import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contactMessages, partnershipEnquiries, users } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { parseListParams } from "../list-params";
import {
  eraseEnquiry,
  eraseMessage,
  getEnquiry,
  getEnquirySummary,
  getMessage,
  listAdminEnquiries,
  listAdminMessages,
  saveEnquiryReview,
  saveMessageReview,
} from "./repository";
import { INBOX_FILTERS } from "./schema";

let testDb: TestDatabase;
let handlerId: string;
const ids: Record<string, string> = {};
const MISSING = "00000000-0000-4000-8000-000000000000";

const at = (day: number) => new Date(`2027-02-${String(day).padStart(2, "0")}T10:00:00Z`);

beforeAll(async () => {
  testDb = await createTestDb();
  const { db } = testDb;
  const [handler] = await db.insert(users).values({ email: "handler@example.org", name: "Handler", passwordHash: "x" }).returning();
  handlerId = handler!.id;

  const enquiries = await db
    .insert(partnershipEnquiries)
    .values([
      {
        reference: "GQ-ENQ-AAAA",
        partnerType: "business",
        organisation: "Demo Water Ltd",
        contactName: "Kofi Demo",
        email: "kofi@example.org",
        interests: ["club_sponsorship", "kit_equipment"],
        message: "We would like to talk about kit.",
        ipHash: "hash-not-for-admins",
        createdAt: at(1),
      },
      {
        reference: "GQ-ENQ-BBBB",
        status: "responded",
        partnerType: "individual",
        contactName: "Esi Demo",
        email: "esi@example.org",
        message: "I would like to help.",
        createdAt: at(2),
      },
    ])
    .returning({ id: partnershipEnquiries.id, reference: partnershipEnquiries.reference });
  const messages = await db
    .insert(contactMessages)
    .values([
      { reference: "GQ-MSG-AAAA", name: "Yaw Demo", email: "yaw@example.org", topic: "media", subject: "Please remove a photo", message: "Thanks.", createdAt: at(3) },
      {
        reference: "GQ-MSG-BBBB",
        status: "in_progress",
        name: "Adjoa Demo",
        email: "adjoa@example.org",
        topic: "general",
        subject: "Training times",
        message: "When do you train?",
        createdAt: at(4),
      },
      { reference: "GQ-MSG-CCCC", status: "closed", name: "Kwame Demo", email: "kwame@example.org", topic: "press", subject: "Interview", message: "Hello.", createdAt: at(5) },
    ])
    .returning({ id: contactMessages.id, reference: contactMessages.reference });
  for (const row of [...enquiries, ...messages]) ids[row.reference] = row.id;
});

afterAll(async () => {
  await testDb.close();
});

const params = (query: Record<string, string>) => parseListParams(query, INBOX_FILTERS);
const references = (rows: readonly { reference: string }[]) => rows.map((row) => row.reference);

describe("partnership enquiries", () => {
  it("lists newest first and filters to those still waiting for a reply", async () => {
    expect(references((await listAdminEnquiries(testDb.db, params({}))).rows)).toEqual(["GQ-ENQ-BBBB", "GQ-ENQ-AAAA"]);
    expect(references((await listAdminEnquiries(testDb.db, params({ status: "open" }))).rows)).toEqual(["GQ-ENQ-AAAA"]);
    expect(references((await listAdminEnquiries(testDb.db, params({ status: "responded" }))).rows)).toEqual(["GQ-ENQ-BBBB"]);
  });

  it("searches the organisation, the contact, the email and the reference", async () => {
    for (const q of ["demo water", "kofi demo", "kofi@example", "enq-aaaa"]) {
      expect(references((await listAdminEnquiries(testDb.db, params({ q }))).rows)).toEqual(["GQ-ENQ-AAAA"]);
    }
  });

  it("leaves contact details and the IP hash out of the list", async () => {
    const keys = Object.keys((await listAdminEnquiries(testDb.db, params({}))).rows[0]!);
    for (const field of ["email", "phone", "website", "message", "ipHash", "adminNotes"]) expect(keys).not.toContain(field);
  });

  it("reads the full enquiry without the IP hash", async () => {
    const enquiry = await getEnquiry(testDb.db, ids["GQ-ENQ-AAAA"]!);
    expect(enquiry).toMatchObject({ organisation: "Demo Water Ltd", email: "kofi@example.org", interests: ["club_sponsorship", "kit_equipment"], handlerName: null });
    expect(Object.keys(enquiry!)).not.toContain("ipHash");
    expect(await getEnquiry(testDb.db, MISSING)).toBeNull();
  });

  it("records the status, the notes and who handled it", async () => {
    const id = ids["GQ-ENQ-AAAA"]!;
    expect(await saveEnquiryReview(testDb.db, { id, status: "in_progress", adminNotes: "Called back on Monday." }, handlerId)).toBe(true);
    expect(await getEnquiry(testDb.db, id)).toMatchObject({ status: "in_progress", adminNotes: "Called back on Monday.", handlerName: "Handler" });
    expect(await getEnquirySummary(testDb.db, id)).toEqual({ id, reference: "GQ-ENQ-AAAA", status: "in_progress", adminNotes: "Called back on Monday." });
    expect(await saveEnquiryReview(testDb.db, { id: MISSING, status: "closed", adminNotes: null }, handlerId)).toBe(false);
  });

  it("erases an enquiry and returns only its reference", async () => {
    const id = ids["GQ-ENQ-BBBB"]!;
    expect(await eraseEnquiry(testDb.db, id)).toEqual({ id, reference: "GQ-ENQ-BBBB" });
    expect(await getEnquiry(testDb.db, id)).toBeNull();
    expect(await eraseEnquiry(testDb.db, id)).toBeNull();
  });
});

describe("contact messages", () => {
  it("lists newest first and filters to those still waiting for a reply", async () => {
    expect(references((await listAdminMessages(testDb.db, params({}))).rows)).toEqual(["GQ-MSG-CCCC", "GQ-MSG-BBBB", "GQ-MSG-AAAA"]);
    expect(references((await listAdminMessages(testDb.db, params({ status: "open" }))).rows)).toEqual(["GQ-MSG-BBBB", "GQ-MSG-AAAA"]);
  });

  it("searches the name, the email, the subject and the reference", async () => {
    for (const q of ["yaw demo", "yaw@example", "remove a photo", "msg-aaaa"]) {
      expect(references((await listAdminMessages(testDb.db, params({ q }))).rows)).toEqual(["GQ-MSG-AAAA"]);
    }
  });

  it("leaves the email, phone and message out of the list", async () => {
    const keys = Object.keys((await listAdminMessages(testDb.db, params({}))).rows[0]!);
    for (const field of ["email", "phone", "message", "ipHash", "adminNotes"]) expect(keys).not.toContain(field);
  });

  it("records a review and erases a message", async () => {
    const id = ids["GQ-MSG-AAAA"]!;
    expect(await saveMessageReview(testDb.db, { id, status: "responded", adminNotes: null }, handlerId)).toBe(true);
    expect(await getMessage(testDb.db, id)).toMatchObject({ status: "responded", adminNotes: null, handlerName: "Handler", topic: "media" });
    expect(await eraseMessage(testDb.db, id)).toEqual({ id, reference: "GQ-MSG-AAAA" });
    expect(await getMessage(testDb.db, id)).toBeNull();
  });
});
