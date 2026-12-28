"use server";

import { CACHE_TAGS } from "@/lib/cache-tags";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { statusAuditAction, statusChangeMessage, statusChangeSchema, statusUpdate } from "../content-status";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import { deleteMilestone as deleteMilestoneRow, getMilestone, insertMilestone, setMilestoneStatus, updateMilestone } from "./repository";
import { milestoneFormSchema } from "./schema";

export async function saveMilestone(formData: FormData): Promise<ActionResult> {
  return runAdminAction("club:manage", async (context) => {
    const parsed = parseForm(milestoneFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, ...values } = parsed.data;

    if (!id) {
      const created = await context.db.transaction(async (tx) => {
        const row = await insertMilestone(tx, values);
        await context.audit({ action: "milestone.create", entityType: "milestone", entityId: row.id, summary: `Added "${row.title}" (${row.year}) as a draft` }, tx);
        return row;
      });
      return actionOk("Milestone saved as a draft.", `/admin/history/${created.id}`);
    }

    const existing = await getMilestone(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    await context.db.transaction(async (tx) => {
      await updateMilestone(tx, id, values);
      await context.audit({ action: "milestone.update", entityType: "milestone", entityId: id, summary: `Edited "${values.title}" (${values.year})` }, tx);
    });
    if (existing.status === "published") context.refresh(CACHE_TAGS.milestones);
    return actionOk(existing.status === "published" ? "Changes saved and live on the site." : "Changes saved.");
  });
}

export async function changeMilestoneStatus(formData: FormData): Promise<ActionResult> {
  return runAdminAction("club:manage", async (context) => {
    const parsed = parseForm(statusChangeSchema, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);
    const { id, status } = parsed.data;

    const existing = await getMilestone(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    if (existing.status === status) return actionOk("Nothing to change.");

    const update = statusUpdate(status, existing.publishedAt, context.now);
    await context.db.transaction(async (tx) => {
      await setMilestoneStatus(tx, id, update);
      await context.audit({ action: statusAuditAction("milestone", existing.status, status), entityType: "milestone", entityId: id, summary: `"${existing.title}": ${existing.status} to ${status}` }, tx);
    });
    context.refresh(CACHE_TAGS.milestones);
    return actionOk(statusChangeMessage("Milestone", status, update.publishedAt, context.now));
  });
}

export async function deleteMilestone(formData: FormData): Promise<ActionResult> {
  return runAdminAction("club:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const deleted = await context.db.transaction(async (tx) => {
      const row = await deleteMilestoneRow(tx, parsed.data.id);
      if (row) await context.audit({ action: "milestone.delete", entityType: "milestone", entityId: row.id, summary: `Deleted "${row.title}" (${row.year})` }, tx);
      return row;
    });
    if (!deleted) return actionFail(NOT_FOUND_MESSAGE);
    if (deleted.status === "published") context.refresh(CACHE_TAGS.milestones);
    return actionOk("Milestone deleted.", "/admin/history");
  });
}
