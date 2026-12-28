"use server";

import { CACHE_TAGS } from "@/lib/cache-tags";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { consentRecordedAt, statusAuditAction, statusChangeMessage, statusChangeSchema, statusUpdate } from "../content-status";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import { deleteStaffMember, getStaffMember, insertStaffMember, setStaffStatus, updateStaffMember } from "./repository";
import { staffFormSchema, staffPublishProblem } from "./schema";

export async function saveStaffMember(formData: FormData): Promise<ActionResult> {
  return runAdminAction("team:manage", async (context) => {
    const parsed = parseForm(staffFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, ...values } = parsed.data;

    if (!id) {
      const recordedAt = consentRecordedAt(values.publicationConsent, { consent: false, recordedAt: null }, context.now);
      const created = await context.db.transaction(async (tx) => {
        const row = await insertStaffMember(tx, { ...values, consentRecordedAt: recordedAt });
        await context.audit({ action: "staff.create", entityType: "staff", entityId: row.id, summary: `Added ${row.name} (${row.roleTitle}) as a draft` }, tx);
        return row;
      });
      return actionOk("Saved as a draft.", `/admin/staff/${created.id}`);
    }

    const existing = await getStaffMember(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);

    const recordedAt = consentRecordedAt(values.publicationConsent, { consent: existing.publicationConsent, recordedAt: existing.consentRecordedAt }, context.now);
    const withdrawn = existing.publicationConsent && !values.publicationConsent;
    const takenDown = withdrawn && existing.status === "published";

    await context.db.transaction(async (tx) => {
      await updateStaffMember(tx, id, { ...values, consentRecordedAt: recordedAt, ...(takenDown ? { status: "draft" as const } : {}) });
      await context.audit({ action: "staff.update", entityType: "staff", entityId: id, summary: `Edited ${values.name}` }, tx);
      if (withdrawn) {
        await context.audit({ action: "staff.consent_withdrawn", entityType: "staff", entityId: id, summary: takenDown ? "Consent withdrawn; taken off the site" : "Consent withdrawn" }, tx);
      }
    });

    if (existing.status === "published") context.refresh(CACHE_TAGS.staff);
    if (takenDown) return actionOk("Saved. Consent was withdrawn, so they have been taken off the site and moved to drafts.");
    return actionOk(existing.status === "published" ? "Changes saved and live on the site." : "Changes saved.");
  });
}

export async function changeStaffStatus(formData: FormData): Promise<ActionResult> {
  return runAdminAction("team:manage", async (context) => {
    const parsed = parseForm(statusChangeSchema, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);
    const { id, status } = parsed.data;

    const existing = await getStaffMember(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    if (existing.status === status) return actionOk("Nothing to change.");
    if (status === "published") {
      const problem = staffPublishProblem(existing);
      if (problem) return actionFail(problem);
    }

    const update = statusUpdate(status, existing.publishedAt, context.now);
    await context.db.transaction(async (tx) => {
      await setStaffStatus(tx, id, update);
      await context.audit(
        { action: statusAuditAction("staff", existing.status, status), entityType: "staff", entityId: id, summary: `${existing.name}: ${existing.status} to ${status}` },
        tx,
      );
    });
    context.refresh(CACHE_TAGS.staff);
    return actionOk(statusChangeMessage("Profile", status, update.publishedAt, context.now));
  });
}

export async function deleteStaff(formData: FormData): Promise<ActionResult> {
  return runAdminAction("team:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const deleted = await context.db.transaction(async (tx) => {
      const row = await deleteStaffMember(tx, parsed.data.id);
      if (row) await context.audit({ action: "staff.delete", entityType: "staff", entityId: row.id, summary: `Deleted ${row.name} (${row.roleTitle})` }, tx);
      return row;
    });
    if (!deleted) return actionFail(NOT_FOUND_MESSAGE);
    context.refresh(CACHE_TAGS.staff);
    return actionOk("Deleted.", "/admin/staff");
  });
}
