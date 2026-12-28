"use server";

import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import { eraseApplication, getApplicationSummary, saveApplicationReview } from "./repository";
import { applicationReviewSchema, statusChangeSummary } from "./schema";

/*
 * Applications are never shown on the public site, so these actions refresh
 * no public cache. Audit entries name the application by its reference only.
 */

export async function reviewApplication(formData: FormData): Promise<ActionResult> {
  return runAdminAction("applications:manage", async (context) => {
    const parsed = parseForm(applicationReviewSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const review = parsed.data;

    const existing = await getApplicationSummary(context.db, review.id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    const statusChanged = existing.status !== review.status;
    const notesChanged = (existing.adminNotes ?? null) !== review.adminNotes;
    if (!statusChanged && !notesChanged) return actionOk("Nothing to change.");

    // Erased in another tab since it was read: nothing was saved, so nothing is audited.
    const saved = await context.db.transaction(async (tx) => {
      if (!(await saveApplicationReview(tx, review, context.actor.id, context.now))) return false;
      await context.audit(
        statusChanged
          ? {
              action: "application.status",
              entityType: "application",
              entityId: existing.id,
              summary: statusChangeSummary(existing.reference, existing.status, review.status) + (notesChanged ? " (notes updated)" : ""),
            }
          : { action: "application.notes", entityType: "application", entityId: existing.id, summary: `${existing.reference}: notes updated` },
        tx,
      );
      return true;
    });
    if (!saved) return actionFail(NOT_FOUND_MESSAGE);
    return actionOk(statusChanged ? "Status updated." : "Notes saved.");
  });
}

export async function deleteApplication(formData: FormData): Promise<ActionResult> {
  return runAdminAction("applications:delete", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const erased = await context.db.transaction(async (tx) => {
      const row = await eraseApplication(tx, parsed.data.id);
      if (row) await context.audit({ action: "application.delete", entityType: "application", entityId: row.id, summary: `Erased application ${row.reference}` }, tx);
      return row;
    });
    if (!erased) return actionFail(NOT_FOUND_MESSAGE);
    return actionOk(`Application ${erased.reference} erased.`, "/admin/applications");
  });
}
