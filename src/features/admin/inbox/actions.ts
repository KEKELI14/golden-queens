"use server";

import type { Database } from "@/db/client";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import {
  eraseEnquiry,
  eraseMessage,
  getEnquirySummary,
  getMessageSummary,
  saveEnquiryReview,
  saveMessageReview,
  type Erased,
  type InboxSummary,
} from "./repository";
import { inboxReviewSchema, inboxStatusSummary, type InboxReview } from "./schema";

/*
 * Enquiries and messages are never shown on the public site, so these
 * actions refresh no public cache. Audit entries name items by reference.
 */

interface InboxKind {
  entityType: "enquiry" | "message";
  noun: string;
  listPath: string;
  summary: (db: Database, id: string) => Promise<InboxSummary | null>;
  save: (db: Database, review: InboxReview, handlerId: string) => Promise<boolean>;
  erase: (db: Database, id: string) => Promise<Erased | null>;
}

const ENQUIRY: InboxKind = {
  entityType: "enquiry",
  noun: "Enquiry",
  listPath: "/admin/enquiries",
  summary: getEnquirySummary,
  save: saveEnquiryReview,
  erase: eraseEnquiry,
};

const MESSAGE: InboxKind = {
  entityType: "message",
  noun: "Message",
  listPath: "/admin/messages",
  summary: getMessageSummary,
  save: saveMessageReview,
  erase: eraseMessage,
};

function review(kind: InboxKind, formData: FormData): Promise<ActionResult> {
  return runAdminAction("enquiries:manage", async (context) => {
    const parsed = parseForm(inboxReviewSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const values = parsed.data;

    const existing = await kind.summary(context.db, values.id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    const statusChanged = existing.status !== values.status;
    const notesChanged = existing.adminNotes !== values.adminNotes;
    if (!statusChanged && !notesChanged) return actionOk("Nothing to change.");

    // Deleted in another tab since it was read: nothing was saved, so nothing is audited.
    const saved = await context.db.transaction(async (tx) => {
      if (!(await kind.save(tx, values, context.actor.id))) return false;
      await context.audit(
        statusChanged
          ? {
              action: `${kind.entityType}.status`,
              entityType: kind.entityType,
              entityId: existing.id,
              summary: inboxStatusSummary(existing.reference, existing.status, values.status) + (notesChanged ? " (notes updated)" : ""),
            }
          : { action: `${kind.entityType}.notes`, entityType: kind.entityType, entityId: existing.id, summary: `${existing.reference}: notes updated` },
        tx,
      );
      return true;
    });
    if (!saved) return actionFail(NOT_FOUND_MESSAGE);
    return actionOk(statusChanged ? "Status updated." : "Notes saved.");
  });
}

function erase(kind: InboxKind, formData: FormData): Promise<ActionResult> {
  return runAdminAction("enquiries:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const erased = await context.db.transaction(async (tx) => {
      const row = await kind.erase(tx, parsed.data.id);
      if (row) await context.audit({ action: `${kind.entityType}.delete`, entityType: kind.entityType, entityId: row.id, summary: `Deleted ${row.reference}` }, tx);
      return row;
    });
    if (!erased) return actionFail(NOT_FOUND_MESSAGE);
    return actionOk(`${kind.noun} ${erased.reference} deleted.`, kind.listPath);
  });
}

export async function reviewEnquiry(formData: FormData): Promise<ActionResult> {
  return review(ENQUIRY, formData);
}

export async function deleteEnquiry(formData: FormData): Promise<ActionResult> {
  return erase(ENQUIRY, formData);
}

export async function reviewMessage(formData: FormData): Promise<ActionResult> {
  return review(MESSAGE, formData);
}

export async function deleteMessage(formData: FormData): Promise<ActionResult> {
  return erase(MESSAGE, formData);
}
