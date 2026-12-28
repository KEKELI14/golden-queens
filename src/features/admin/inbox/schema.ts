import { z } from "zod";
import { enquiryStatus } from "@/db/schema";
import { optionsFrom, type FormItem } from "../form-fields";
import { choice, optionalBlock, requiredId } from "../form-input";

/*
 * Partnership enquiries (/partnerships) and contact messages (/contact)
 * share one way of working: each moves from new to closed, with notes only
 * administrators see. Audit entries name them by reference, never by the
 * sender's name or address.
 */

export const INBOX_STATUSES = enquiryStatus.enumValues;
export type InboxStatus = (typeof INBOX_STATUSES)[number];

export const INBOX_STATUS_LABELS: Readonly<Record<InboxStatus, string>> = {
  new: "New",
  in_progress: "In progress",
  responded: "Replied",
  closed: "Closed",
};

type Tone = "info" | "warning" | "success" | "neutral";

export const INBOX_STATUS_TONES: Readonly<Record<InboxStatus, Tone>> = {
  new: "info",
  in_progress: "warning",
  responded: "success",
  closed: "neutral",
};

/** Still needing someone: new, or picked up but not yet answered. */
export const OPEN_INBOX_STATUSES = ["new", "in_progress"] as const satisfies readonly InboxStatus[];

export const OPEN_FILTER = "open";
export const INBOX_FILTERS = [OPEN_FILTER, ...INBOX_STATUSES] as const;
export type InboxFilter = (typeof INBOX_FILTERS)[number];

export const INBOX_FILTER_OPTIONS: readonly { value: InboxFilter; label: string }[] = [
  { value: OPEN_FILTER, label: "Waiting for a reply" },
  ...optionsFrom(INBOX_STATUS_LABELS),
];

export function inboxStatusesFor(filter: InboxFilter | null): readonly InboxStatus[] | null {
  if (filter === null) return null;
  return filter === OPEN_FILTER ? OPEN_INBOX_STATUSES : [filter];
}

export const MAX_INBOX_NOTES = 4000;

export const inboxReviewSchema = z.object({
  id: requiredId("This item could not be found. Reload the page and try again."),
  status: choice(INBOX_STATUSES, "Choose a status from the list."),
  adminNotes: optionalBlock(MAX_INBOX_NOTES),
});

export type InboxReview = z.output<typeof inboxReviewSchema>;

export const INBOX_REVIEW_ITEMS: FormItem[] = [
  {
    kind: "select",
    name: "status",
    label: "Status",
    required: true,
    options: optionsFrom(INBOX_STATUS_LABELS),
    placeholder: "Choose a status",
    width: "half",
    hint: "The site does not send replies: answer from the club's own email or phone, then mark it as replied.",
  },
  {
    kind: "textarea",
    name: "adminNotes",
    label: "Club notes",
    rows: 5,
    maxLength: MAX_INBOX_NOTES,
    hint: "Seen only by administrators. Note who replied and what was agreed.",
  },
];

export function inboxStatusSummary(reference: string, from: InboxStatus, to: InboxStatus): string {
  return `${reference}: ${INBOX_STATUS_LABELS[from]} to ${INBOX_STATUS_LABELS[to]}`;
}
