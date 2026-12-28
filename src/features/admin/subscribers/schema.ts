import { subscriberStatus } from "@/db/schema";
import { optionsFrom } from "../form-fields";

/*
 * The newsletter list in /admin. The site collects double opt-in sign-ups
 * but sends no newsletter itself: the club exports confirmed addresses to
 * whatever it sends with. Audit entries never record an address.
 */

export const SUBSCRIBER_STATUSES = subscriberStatus.enumValues;
export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number];

export const SUBSCRIBER_STATUS_LABELS: Readonly<Record<SubscriberStatus, string>> = {
  pending: "Not confirmed yet",
  confirmed: "Subscribed",
  unsubscribed: "Unsubscribed",
};

export const SUBSCRIBER_STATUS_TONES: Readonly<Record<SubscriberStatus, "warning" | "success" | "neutral">> = {
  pending: "warning",
  confirmed: "success",
  unsubscribed: "neutral",
};

export const SUBSCRIBER_FILTER_OPTIONS = optionsFrom(SUBSCRIBER_STATUS_LABELS);

export interface ExportRow {
  email: string;
  firstName: string | null;
  confirmedAt: Date | null;
}

const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * One CSV cell. Quotes are doubled, and a value a spreadsheet would run as a
 * formula (=, +, -, @) is prefixed with an apostrophe so it stays text.
 */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) || safe !== value ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Confirmed subscribers as CSV, with a header row and Windows line endings for spreadsheet tools. */
export function subscribersCsv(rows: readonly ExportRow[]): string {
  const lines = [
    ["Email", "First name", "Confirmed (UTC)"].join(","),
    ...rows.map((row) => [csvCell(row.email), csvCell(row.firstName ?? ""), row.confirmedAt ? row.confirmedAt.toISOString() : ""].join(",")),
  ];
  return `${lines.join("\r\n")}\r\n`;
}

export function exportFileName(now: Date): string {
  return `golden-queens-newsletter-${now.toISOString().slice(0, 10)}.csv`;
}
