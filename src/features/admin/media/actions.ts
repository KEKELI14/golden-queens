"use server";

import { CACHE_TAGS } from "@/lib/cache-tags";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import { deleteMedia as deleteMediaRow, getMedia, insertVideo, updateMediaDetails } from "./repository";
import { mediaDetailsSchema, videoFormSchema } from "./schema";
import { serverStorageEnvironment, storageFor } from "./storage";

/** Every public page that shows a library item reads it through one of these tags. */
const PUBLIC_MEDIA_TAGS = [CACHE_TAGS.media, CACHE_TAGS.galleries] as const;

export async function saveMediaDetails(formData: FormData): Promise<ActionResult> {
  return runAdminAction("media:upload", async (context) => {
    const parsed = parseForm(mediaDetailsSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, ...submitted } = parsed.data;
    if (!id) return actionFail(NOT_FOUND_MESSAGE);

    const existing = await getMedia(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);

    // Only a content administrator can grant or withdraw permission to publish.
    const values = context.can("media:manage")
      ? submitted
      : { ...submitted, usageConsentConfirmed: existing.usageConsentConfirmed, usageConsentNote: existing.usageConsentNote };
    const consentChanged = values.usageConsentConfirmed !== existing.usageConsentConfirmed;

    await context.db.transaction(async (tx) => {
      await updateMediaDetails(tx, id, values);
      await context.audit({ action: "media.update", entityType: "media", entityId: id, summary: "Edited description and credits" }, tx);
      if (consentChanged) {
        await context.audit(
          {
            action: values.usageConsentConfirmed ? "media.consent_confirmed" : "media.consent_withdrawn",
            entityType: "media",
            entityId: id,
            summary: values.usageConsentConfirmed ? "Confirmed permission to publish" : "Withdrew permission to publish; hidden from the site",
          },
          tx,
        );
      }
    });

    if (existing.usageConsentConfirmed || values.usageConsentConfirmed) context.refresh(...PUBLIC_MEDIA_TAGS);
    if (consentChanged && !values.usageConsentConfirmed) return actionOk("Saved. Consent withdrawn: the item is hidden everywhere on the site.");
    if (consentChanged) return actionOk("Saved. Consent confirmed: the item can now appear where it is used.");
    return actionOk("Details saved.");
  });
}

export async function addVideo(formData: FormData): Promise<ActionResult> {
  return runAdminAction("media:upload", async (context) => {
    const parsed = parseForm(videoFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const values = context.can("media:manage") ? parsed.data : { ...parsed.data, usageConsentConfirmed: false, usageConsentNote: null };

    const created = await context.db.transaction(async (tx) => {
      const row = await insertVideo(tx, { ...values, uploadedBy: context.session.user.id });
      await context.audit({ action: "media.add_video", entityType: "media", entityId: row.id, summary: `Added ${row.videoProvider} video "${row.altText}"` }, tx);
      return row;
    });
    return actionOk("Video added to the library.", `/admin/media/${created.id}`);
  });
}

export async function deleteMedia(formData: FormData): Promise<ActionResult> {
  return runAdminAction("media:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const deleted = await context.db.transaction(async (tx) => {
      const row = await deleteMediaRow(tx, parsed.data.id);
      if (row) {
        await context.audit(
          { action: "media.delete", entityType: "media", entityId: row.id, summary: `Deleted ${row.kind === "image" ? "a photo" : "a video"}${row.altText ? ` "${row.altText}"` : ""}` },
          tx,
        );
      }
      return row;
    });
    if (!deleted) return actionFail(NOT_FOUND_MESSAGE);
    if (deleted.usageConsentConfirmed) context.refresh(...PUBLIC_MEDIA_TAGS);

    // The record is gone, so the file is unreachable from the site; removing it is housekeeping.
    if (deleted.kind === "image" && deleted.storageKey && deleted.url) {
      const storage = storageFor(deleted.storageDriver, serverStorageEnvironment());
      const removed = storage
        ? await storage.remove({ key: deleted.storageKey, url: deleted.url }).then(
            () => true,
            () => false,
          )
        : false;
      if (!removed) {
        console.error("[admin] could not remove a deleted photo's file", { driver: deleted.storageDriver, key: deleted.storageKey });
        return actionOk("Deleted from the library. The stored file could not be removed and may need clearing from storage.", "/admin/media");
      }
    }
    return actionOk("Deleted from the library.", "/admin/media");
  });
}
