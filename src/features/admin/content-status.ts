import { z } from "zod";
import { choice, requiredId } from "./form-input";

/*
 * The editorial lifecycle shared by articles, players, staff, galleries and
 * milestones: draft, published, archived. Public pages only ever show
 * published records, so these transitions decide what visitors see.
 */

export const CONTENT_STATUSES = ["draft", "published", "archived"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const CONTENT_STATUS_LABELS: Readonly<Record<ContentStatus, string>> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

export const CONTENT_STATUS_FILTERS = CONTENT_STATUSES.map((value) => ({ value, label: CONTENT_STATUS_LABELS[value] }));

/** What a status button posts: the record and the status it should move to. */
export const statusChangeSchema = z.object({
  id: requiredId("This item could not be found. Reload the page and try again."),
  status: choice(CONTENT_STATUSES, "Choose draft, published or archived."),
});

export interface StatusUpdate {
  status: ContentStatus;
  publishedAt: Date | null;
}

/**
 * The columns to write for a move to `target`. Publishing keeps an existing
 * publication date (an article published last month and briefly withdrawn
 * keeps its place; a future date stays a scheduled post) and otherwise
 * stamps now. Leaving published keeps the date as history.
 */
export function statusUpdate(target: ContentStatus, currentPublishedAt: Date | null, now: Date): StatusUpdate {
  if (target === "published") return { status: target, publishedAt: currentPublishedAt ?? now };
  return { status: target, publishedAt: currentPublishedAt };
}

/** The audit action for a move, e.g. "article.publish". */
export function statusAuditAction(entityType: string, from: ContentStatus, to: ContentStatus): string {
  if (to === "published") return `${entityType}.publish`;
  if (to === "archived") return `${entityType}.archive`;
  return from === "published" ? `${entityType}.unpublish` : `${entityType}.restore`;
}

/**
 * When publication consent was recorded. The server stamps it at the moment
 * consent is first given (nobody types it in), keeps it while consent
 * stands, and clears it when consent is withdrawn.
 */
export function consentRecordedAt(nextConsent: boolean, previous: { consent: boolean; recordedAt: Date | null }, now: Date): Date | null {
  if (!nextConsent) return null;
  return previous.consent && previous.recordedAt ? previous.recordedAt : now;
}

/** A short past-tense confirmation for the toast and the audit summary. */
export function statusChangeMessage(noun: string, to: ContentStatus, publishedAt: Date | null, now: Date): string {
  if (to === "published") {
    return publishedAt && publishedAt > now ? `${noun} scheduled. It goes live at its publication time.` : `${noun} published. It is now live on the site.`;
  }
  if (to === "archived") return `${noun} archived. It is no longer shown on the site.`;
  return `${noun} moved to drafts. It is no longer shown on the site.`;
}
