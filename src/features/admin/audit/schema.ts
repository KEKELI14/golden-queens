import { z } from "zod";

/*
 * Reading the audit log. Entries are grouped into areas by the first part of
 * their action ("fixture.result" is in Fixtures and competitions). The keyed
 * IP hash and the metadata column are never shown.
 */

export const AUDIT_AREAS = {
  sign_in: { label: "Sign-ins and refusals", prefixes: ["auth"] },
  accounts: { label: "Accounts", prefixes: ["user"] },
  news: { label: "News", prefixes: ["article", "news_category"] },
  team: { label: "Players and staff", prefixes: ["player", "staff"] },
  matches: { label: "Fixtures and competitions", prefixes: ["fixture", "competition", "standing"] },
  media: { label: "Media and galleries", prefixes: ["media", "gallery"] },
  history: { label: "Club history", prefixes: ["milestone"] },
  applications: { label: "Player applications", prefixes: ["application"] },
  inbox: { label: "Enquiries, messages and subscribers", prefixes: ["enquiry", "message", "subscriber"] },
  settings: { label: "Site settings", prefixes: ["settings"] },
} as const satisfies Record<string, { label: string; prefixes: readonly string[] }>;

export type AuditArea = keyof typeof AUDIT_AREAS;

export const AUDIT_AREA_VALUES = Object.keys(AUDIT_AREAS) as AuditArea[];

export const AUDIT_AREA_OPTIONS: readonly { value: AuditArea; label: string }[] = AUDIT_AREA_VALUES.map((value) => ({ value, label: AUDIT_AREAS[value].label }));

export function actionPrefix(action: string): string {
  return action.split(".", 1)[0] ?? action;
}

/** The area an action belongs to, or null for one no area lists yet. */
export function areaOf(action: string): AuditArea | null {
  const prefix = actionPrefix(action);
  return AUDIT_AREA_VALUES.find((area) => (AUDIT_AREAS[area].prefixes as readonly string[]).includes(prefix)) ?? null;
}

const accountFilter = z.uuid();

/** The account filter from the URL, or null when it is missing or not an id. */
export function parseAccountFilter(value: string | undefined): string | null {
  const parsed = accountFilter.safeParse(value);
  return parsed.success ? parsed.data : null;
}
