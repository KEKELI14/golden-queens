"use server";

import type { Gallery } from "@/db/schema";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { statusAuditAction, statusChangeMessage, statusChangeSchema, statusUpdate } from "../content-status";
import { parseForm, recordId } from "../form-input";
import { runAdminAction, type AdminActionContext } from "../run-action";
import {
  deleteGallery as deleteGalleryRow,
  deleteGalleryItem,
  galleryItemCount,
  getGallery,
  getGalleryItem,
  insertGallery,
  insertGalleryItem,
  listGalleryItems,
  moveGalleryItem as moveItem,
  publishableCount,
  setGalleryStatus,
  updateGallery,
} from "./repository";
import { galleryFormSchema, galleryItemSchema, galleryPublishProblem, MAX_GALLERY_ITEMS, moveItemSchema } from "./schema";

/** Galleries appear on /media and their videos among the latest highlights. */
function refreshIfLive(context: AdminActionContext, gallery: Pick<Gallery, "status">): void {
  if (gallery.status === "published") context.refresh(CACHE_TAGS.galleries, CACHE_TAGS.media);
}

export async function saveGallery(formData: FormData): Promise<ActionResult> {
  return runAdminAction("media:manage", async (context) => {
    const parsed = parseForm(galleryFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, ...values } = parsed.data;

    if (!id) {
      const created = await context.db.transaction(async (tx) => {
        const row = await insertGallery(tx, values);
        await context.audit({ action: "gallery.create", entityType: "gallery", entityId: row.id, summary: `Created gallery "${row.title}"` }, tx);
        return row;
      });
      return actionOk("Gallery saved as a draft. Add photos and videos next.", `/admin/galleries/${created.id}`);
    }

    const existing = await getGallery(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    await context.db.transaction(async (tx) => {
      await updateGallery(tx, id, values);
      await context.audit({ action: "gallery.update", entityType: "gallery", entityId: id, summary: `Edited gallery "${values.title}"` }, tx);
    });
    refreshIfLive(context, existing);
    return actionOk(existing.status === "published" ? "Changes saved and live on the site." : "Changes saved.");
  });
}

export async function changeGalleryStatus(formData: FormData): Promise<ActionResult> {
  return runAdminAction("media:manage", async (context) => {
    const parsed = parseForm(statusChangeSchema, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);
    const { id, status } = parsed.data;

    const existing = await getGallery(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    if (existing.status === status) return actionOk("Nothing to change.");
    if (status === "published") {
      const problem = galleryPublishProblem(publishableCount(await listGalleryItems(context.db, id)));
      if (problem) return actionFail(problem);
    }

    const update = statusUpdate(status, existing.publishedAt, context.now);
    await context.db.transaction(async (tx) => {
      await setGalleryStatus(tx, id, update);
      await context.audit({ action: statusAuditAction("gallery", existing.status, status), entityType: "gallery", entityId: id, summary: `"${existing.title}": ${existing.status} to ${status}` }, tx);
    });
    context.refresh(CACHE_TAGS.galleries, CACHE_TAGS.media);
    return actionOk(statusChangeMessage("Gallery", status, update.publishedAt, context.now));
  });
}

export async function deleteGallery(formData: FormData): Promise<ActionResult> {
  return runAdminAction("media:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const deleted = await context.db.transaction(async (tx) => {
      const row = await deleteGalleryRow(tx, parsed.data.id);
      if (row) await context.audit({ action: "gallery.delete", entityType: "gallery", entityId: row.id, summary: `Deleted gallery "${row.title}" (its photos stay in the media library)` }, tx);
      return row;
    });
    if (!deleted) return actionFail(NOT_FOUND_MESSAGE);
    refreshIfLive(context, deleted);
    return actionOk("Gallery deleted. Its photos and videos are still in the media library.", "/admin/galleries");
  });
}

/* ---------- Items ---------- */

export async function addGalleryItem(formData: FormData): Promise<ActionResult> {
  return runAdminAction("media:manage", async (context) => {
    const parsed = parseForm(galleryItemSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { galleryId, ...values } = parsed.data;

    const gallery = await getGallery(context.db, galleryId);
    if (!gallery) return actionFail(NOT_FOUND_MESSAGE);
    if ((await galleryItemCount(context.db, galleryId)) >= MAX_GALLERY_ITEMS) {
      return actionFail(`A gallery holds at most ${MAX_GALLERY_ITEMS} items. Start a second gallery for the rest.`);
    }

    await context.db.transaction(async (tx) => {
      await insertGalleryItem(tx, galleryId, values);
      await context.audit({ action: "gallery.item_add", entityType: "gallery", entityId: galleryId, summary: `Added an item to "${gallery.title}"` }, tx);
    });
    refreshIfLive(context, gallery);
    return actionOk("Added to the gallery.");
  });
}

export async function moveGalleryItem(formData: FormData): Promise<ActionResult> {
  return runAdminAction("media:manage", async (context) => {
    const parsed = parseForm(moveItemSchema, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const item = await getGalleryItem(context.db, parsed.data.id);
    const gallery = item ? await getGallery(context.db, item.galleryId) : null;
    if (!item || !gallery) return actionFail(NOT_FOUND_MESSAGE);

    const moved = await context.db.transaction((tx) => moveItem(tx, item, parsed.data.direction));
    if (!moved) return actionOk("It is already at that end of the gallery.");
    refreshIfLive(context, gallery);
    return actionOk(parsed.data.direction === "up" ? "Moved up." : "Moved down.");
  });
}

export async function removeGalleryItem(formData: FormData): Promise<ActionResult> {
  return runAdminAction("media:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const item = await getGalleryItem(context.db, parsed.data.id);
    const gallery = item ? await getGallery(context.db, item.galleryId) : null;
    if (!item || !gallery) return actionFail(NOT_FOUND_MESSAGE);
    if (gallery.status === "published") {
      const remaining = (await listGalleryItems(context.db, gallery.id)).filter((row) => row.id !== item.id);
      if (galleryPublishProblem(publishableCount(remaining))) {
        return actionFail("This is the last visible item of a published gallery. Unpublish the gallery before removing it.");
      }
    }

    await context.db.transaction(async (tx) => {
      await deleteGalleryItem(tx, item.id);
      await context.audit({ action: "gallery.item_remove", entityType: "gallery", entityId: gallery.id, summary: `Removed an item from "${gallery.title}"` }, tx);
    });
    refreshIfLive(context, gallery);
    return actionOk("Removed from the gallery. It is still in the media library.");
  });
}
