"use server";

import { CACHE_TAGS } from "@/lib/cache-tags";
import { SETTING_KEYS } from "@/lib/settings/schema";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, type ActionResult } from "../action-result";
import { parseForm } from "../form-input";
import { runAdminAction } from "../run-action";
import { deleteSetting, saveSetting } from "./repository";
import { contactFormSchema, describeContact, describeSocials, isPublishable, locationFormSchema, socialFormSchema } from "./schema";

/*
 * Each save is checked again against the schema the public site reads with,
 * audited, and then the cached club details are refreshed so the footer,
 * Contact page and map change straight away.
 */

const NOT_PUBLISHABLE = "That could not be saved in a form the site can show. Check the fields and try again.";

export async function saveContactSettings(formData: FormData): Promise<ActionResult> {
  return runAdminAction("settings:manage", async (context) => {
    const parsed = parseForm(contactFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const value = parsed.data;
    if (!isPublishable("contact", value)) return actionFail(NOT_PUBLISHABLE);

    await context.db.transaction(async (tx) => {
      await saveSetting(tx, SETTING_KEYS.contact, value, context.actor.id);
      await context.audit({ action: "settings.contact", entityType: "setting", entityId: SETTING_KEYS.contact, summary: `Contact details now shown: ${describeContact(value)}` }, tx);
    });
    context.refresh(CACHE_TAGS.settings);
    return actionOk("Contact details saved and live on the site.");
  });
}

export async function saveSocialSettings(formData: FormData): Promise<ActionResult> {
  return runAdminAction("settings:manage", async (context) => {
    const parsed = parseForm(socialFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const links = parsed.data;
    if (!isPublishable("social", links)) return actionFail(NOT_PUBLISHABLE);

    await context.db.transaction(async (tx) => {
      await saveSetting(tx, SETTING_KEYS.social, links, context.actor.id);
      await context.audit({ action: "settings.social", entityType: "setting", entityId: SETTING_KEYS.social, summary: `Social accounts now shown: ${describeSocials(links)}` }, tx);
    });
    context.refresh(CACHE_TAGS.settings);
    return actionOk(links.length === 0 ? "Social accounts cleared." : "Social accounts saved and live on the site.");
  });
}

export async function saveLocationSettings(formData: FormData): Promise<ActionResult> {
  return runAdminAction("settings:manage", async (context) => {
    const parsed = parseForm(locationFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const value = parsed.data;
    if (!isPublishable("location", value)) return actionFail(NOT_PUBLISHABLE);

    await context.db.transaction(async (tx) => {
      await saveSetting(tx, SETTING_KEYS.location, value, context.actor.id);
      await context.audit(
        {
          action: "settings.location",
          entityType: "setting",
          entityId: SETTING_KEYS.location,
          summary: `Pitch location set to ${value.latitude.toFixed(5)}, ${value.longitude.toFixed(5)}`,
        },
        tx,
      );
    });
    context.refresh(CACHE_TAGS.settings);
    return actionOk("Location saved. The map is live on the site.");
  });
}

export async function removeLocationSetting(): Promise<ActionResult> {
  return runAdminAction("settings:manage", async (context) => {
    const removed = await context.db.transaction(async (tx) => {
      const deleted = await deleteSetting(tx, SETTING_KEYS.location);
      if (deleted) await context.audit({ action: "settings.location_removed", entityType: "setting", entityId: SETTING_KEYS.location, summary: "Removed the pitch location" }, tx);
      return deleted;
    });
    if (!removed) return actionOk("There was no location to remove.");
    context.refresh(CACHE_TAGS.settings);
    return actionOk("Location removed. The site no longer shows a map.");
  });
}
