import { z } from "zod";
import { applicationStatus } from "@/db/schema";
import { ADULT_AGE, ageOn } from "@/features/recruitment/schema";
import { optionsFrom, type FormItem } from "../form-fields";
import { choice, optionalBlock, requiredId } from "../form-input";

/*
 * Reviewing player applications from /join. These are personal details,
 * often of girls under 18, so the admin area shows them only to roles that
 * hold applications:view, and audit entries name an application by its
 * reference, never by the player's name.
 */

export const APPLICATION_STATUSES = applicationStatus.enumValues;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_STATUS_LABELS: Readonly<Record<ApplicationStatus, string>> = {
  received: "New",
  under_review: "Under review",
  trial_invited: "Invited to a trial",
  accepted: "Accepted",
  not_selected: "Not selected",
  withdrawn: "Withdrawn",
};

type Tone = "info" | "warning" | "success" | "neutral" | "danger";

export const APPLICATION_STATUS_TONES: Readonly<Record<ApplicationStatus, Tone>> = {
  received: "info",
  under_review: "warning",
  trial_invited: "warning",
  accepted: "success",
  not_selected: "neutral",
  withdrawn: "neutral",
};

/** Applications still waiting for a decision: what the dashboard counts as "to review". */
export const PENDING_APPLICATION_STATUSES = ["received", "under_review"] as const satisfies readonly ApplicationStatus[];

/** The list filter: one status, or "pending" for every application still waiting for a decision. */
export const PENDING_FILTER = "pending";
export const APPLICATION_FILTERS = [PENDING_FILTER, ...APPLICATION_STATUSES] as const;
export type ApplicationFilter = (typeof APPLICATION_FILTERS)[number];

export const APPLICATION_FILTER_OPTIONS: readonly { value: ApplicationFilter; label: string }[] = [
  { value: PENDING_FILTER, label: "Waiting for review" },
  ...optionsFrom(APPLICATION_STATUS_LABELS),
];

export function statusesFor(filter: ApplicationFilter | null): readonly ApplicationStatus[] | null {
  if (filter === null) return null;
  return filter === PENDING_FILTER ? PENDING_APPLICATION_STATUSES : [filter];
}

export const MAX_ADMIN_NOTES = 4000;

export const applicationReviewSchema = z.object({
  id: requiredId("This application could not be found. Reload the page and try again."),
  status: choice(APPLICATION_STATUSES, "Choose a status from the list."),
  adminNotes: optionalBlock(MAX_ADMIN_NOTES),
});

export type ApplicationReview = z.output<typeof applicationReviewSchema>;

export const APPLICATION_REVIEW_ITEMS: FormItem[] = [
  {
    kind: "select",
    name: "status",
    label: "Status",
    required: true,
    options: optionsFrom(APPLICATION_STATUS_LABELS),
    placeholder: "Choose a status",
    width: "half",
  },
  {
    kind: "textarea",
    name: "adminNotes",
    label: "Club notes",
    rows: 6,
    maxLength: MAX_ADMIN_NOTES,
    hint: "Seen only by administrators who can open applications. Keep notes factual and kind: a family can ask to see what the club holds about them.",
  },
];

export interface ApplicantAge {
  /** Whole years today. */
  now: number;
  /** Whole years on the day the application was sent. */
  whenApplied: number;
  /** Under 18 today: contact goes through the parent or guardian. */
  isMinor: boolean;
}

/** The player's age today and when she applied, from YYYY-MM-DD club dates. */
export function applicantAge(dateOfBirth: string, today: string, appliedOn: string): ApplicantAge {
  const now = ageOn(dateOfBirth, today);
  return { now, whenApplied: ageOn(dateOfBirth, appliedOn), isMinor: now < ADULT_AGE };
}

/** "GQ-AB12-CD34: New to Under review", for the audit log. */
export function statusChangeSummary(reference: string, from: ApplicationStatus, to: ApplicationStatus): string {
  return `${reference}: ${APPLICATION_STATUS_LABELS[from]} to ${APPLICATION_STATUS_LABELS[to]}`;
}
