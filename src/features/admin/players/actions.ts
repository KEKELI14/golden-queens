"use server";

import { CACHE_TAGS } from "@/lib/cache-tags";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { consentRecordedAt, statusAuditAction, statusChangeMessage, statusChangeSchema, statusUpdate } from "../content-status";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import { deletePlayer as deletePlayerRow, getPlayer, insertPlayer, setPlayerStatus, updatePlayer } from "./repository";
import { playerFormSchema, playerPublishProblem } from "./schema";

/** Player names appear on the squad pages, profiles and match pages. */
const PLAYER_TAGS = [CACHE_TAGS.players, CACHE_TAGS.fixtures] as const;

const fullName = (player: { firstName: string; lastName: string }) => `${player.firstName} ${player.lastName}`;

export async function savePlayer(formData: FormData): Promise<ActionResult> {
  return runAdminAction("team:manage", async (context) => {
    const parsed = parseForm(playerFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, ...values } = parsed.data;

    if (!id) {
      const recordedAt = consentRecordedAt(values.publicationConsent, { consent: false, recordedAt: null }, context.now);
      const created = await context.db.transaction(async (tx) => {
        const row = await insertPlayer(tx, { ...values, consentRecordedAt: recordedAt });
        await context.audit({ action: "player.create", entityType: "player", entityId: row.id, summary: `Added ${fullName(row)} as a draft profile` }, tx);
        if (row.publicationConsent) {
          await context.audit({ action: "player.consent_recorded", entityType: "player", entityId: row.id, summary: `Consent recorded (given by ${row.consentGivenBy})` }, tx);
        }
        return row;
      });
      return actionOk("Profile saved as a draft.", `/admin/players/${created.id}`);
    }

    const existing = await getPlayer(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);

    const recordedAt = consentRecordedAt(values.publicationConsent, { consent: existing.publicationConsent, recordedAt: existing.consentRecordedAt }, context.now);
    const withdrawn = existing.publicationConsent && !values.publicationConsent;
    const recorded = !existing.publicationConsent && values.publicationConsent;
    // Without consent a profile cannot stay live: withdrawing it takes the profile down in the same save.
    const takenDown = withdrawn && existing.status === "published";

    await context.db.transaction(async (tx) => {
      await updatePlayer(tx, id, { ...values, consentRecordedAt: recordedAt, ...(takenDown ? { status: "draft" as const } : {}) });
      await context.audit({ action: "player.update", entityType: "player", entityId: id, summary: `Edited ${fullName(values)}` }, tx);
      if (withdrawn) {
        await context.audit(
          { action: "player.consent_withdrawn", entityType: "player", entityId: id, summary: takenDown ? "Consent withdrawn; profile taken off the site" : "Consent withdrawn" },
          tx,
        );
      }
      if (recorded) {
        await context.audit({ action: "player.consent_recorded", entityType: "player", entityId: id, summary: `Consent recorded (given by ${values.consentGivenBy})` }, tx);
      }
    });

    if (existing.status === "published") context.refresh(...PLAYER_TAGS);
    if (takenDown) return actionOk("Saved. Consent was withdrawn, so the profile has been taken off the site and moved to drafts.");
    return actionOk(existing.status === "published" ? "Changes saved and live on the site." : "Changes saved.");
  });
}

export async function changePlayerStatus(formData: FormData): Promise<ActionResult> {
  return runAdminAction("team:manage", async (context) => {
    const parsed = parseForm(statusChangeSchema, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);
    const { id, status } = parsed.data;

    const existing = await getPlayer(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    if (existing.status === status) return actionOk("Nothing to change.");
    if (status === "published") {
      const problem = playerPublishProblem(existing);
      if (problem) return actionFail(problem);
    }

    const update = statusUpdate(status, existing.publishedAt, context.now);
    await context.db.transaction(async (tx) => {
      await setPlayerStatus(tx, id, update);
      await context.audit(
        { action: statusAuditAction("player", existing.status, status), entityType: "player", entityId: id, summary: `${fullName(existing)}: ${existing.status} to ${status}` },
        tx,
      );
    });
    context.refresh(...PLAYER_TAGS);
    return actionOk(statusChangeMessage("Profile", status, update.publishedAt, context.now));
  });
}

export async function deletePlayer(formData: FormData): Promise<ActionResult> {
  return runAdminAction("team:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const deleted = await context.db.transaction(async (tx) => {
      const row = await deletePlayerRow(tx, parsed.data.id);
      if (row) await context.audit({ action: "player.delete", entityType: "player", entityId: row.id, summary: `Deleted the profile of ${fullName(row)}` }, tx);
      return row;
    });
    if (!deleted) return actionFail(NOT_FOUND_MESSAGE);
    context.refresh(...PLAYER_TAGS);
    return actionOk("Player deleted.", "/admin/players");
  });
}
