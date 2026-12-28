"use server";

import { unsubscribe } from "@/features/newsletter/service";
import { actionFail, actionOk, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import { eraseSubscriber } from "./repository";

/*
 * Audit entries identify a subscriber by id only, never by email address,
 * so the audit log does not become a second copy of the mailing list.
 */

export async function unsubscribeSubscriber(formData: FormData): Promise<ActionResult> {
  return runAdminAction("subscribers:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const outcome = await context.db.transaction(async (tx) => {
      const result = await unsubscribe(tx, parsed.data.id, context.now);
      if (result.kind === "unsubscribed" && result.changed) {
        await context.audit({ action: "subscriber.unsubscribe", entityType: "subscriber", entityId: parsed.data.id, summary: "Unsubscribed a newsletter subscriber" }, tx);
      }
      return result;
    });
    if (outcome.kind === "not_found") return actionFail(NOT_FOUND_MESSAGE);
    if (!outcome.changed) return actionOk("Already unsubscribed.");
    return actionOk("Unsubscribed. They will not be included in the next export.");
  });
}

export async function deleteSubscriber(formData: FormData): Promise<ActionResult> {
  return runAdminAction("subscribers:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const erased = await context.db.transaction(async (tx) => {
      const row = await eraseSubscriber(tx, parsed.data.id);
      if (row) await context.audit({ action: "subscriber.delete", entityType: "subscriber", entityId: row.id, summary: "Erased a newsletter subscriber" }, tx);
      return row;
    });
    if (!erased) return actionFail(NOT_FOUND_MESSAGE);
    return actionOk("Subscriber erased.");
  });
}
