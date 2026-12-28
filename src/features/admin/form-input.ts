import { z } from "zod";
import { cleanRawValue, firstIssuePerField } from "@/lib/forms/fields";
import { isValidSlug, MAX_SLUG_LENGTH } from "@/lib/slug";

/*
 * Reading and validating admin forms. Every admin server action parses its
 * FormData through one Zod schema built from these pieces, so validation is
 * always server-side, whatever the browser sent.
 */

/** Longest raw value read from an admin form; article bodies are the longest field. */
export const ADMIN_RAW_LIMIT = 100_000;

export type FieldErrors = Record<string, string>;

/** The text fields of a form, cleaned. Files are skipped and only the first value of a repeated name is kept. */
export function formToObject(formData: FormData): Record<string, string> {
  // No prototype, so a field named "__proto__" is just a key.
  const values: Record<string, string> = Object.create(null);
  for (const [key, raw] of formData.entries()) {
    if (typeof raw !== "string" || key in values || key.startsWith("$ACTION")) continue;
    values[key] = cleanRawValue(raw, ADMIN_RAW_LIMIT);
  }
  return values;
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; fieldErrors: FieldErrors };

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): ParseResult<z.output<S>> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, fieldErrors: firstIssuePerField<string>(result.error.issues) as FieldErrors };
}

export function parseForm<S extends z.ZodType>(schema: S, formData: FormData): ParseResult<z.output<S>> {
  return parseInput(schema, formToObject(formData));
}

/* ---------- Field schemas (FormData values arrive as strings or not at all) ---------- */

const orBlank = (value: unknown) => (value === undefined || value === null ? "" : value);
const orNull = (value: unknown) => (value === undefined || value === null || value === "" ? null : value);
const nullIfEmpty = (value: string) => (value === "" ? null : value);
const tooLong = (max: number) => `Use at most ${max.toLocaleString("en-GB")} characters.`;

const line = z.string().transform((value) => value.replace(/\s+/g, " ").trim());
const block = z.string().transform((value) =>
  value
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim(),
);

/** One line of text: whitespace collapsed. */
export function requiredLine(message: string, max: number) {
  return z.preprocess(orBlank, line.pipe(z.string().min(1, message).max(max, tooLong(max))));
}

export function optionalLine(max: number) {
  return z.preprocess(orBlank, line.pipe(z.string().max(max, tooLong(max))).transform(nullIfEmpty));
}

/** Paragraphs: line breaks kept, runs of blank lines reduced to one. */
export function requiredBlock(message: string, max: number) {
  return z.preprocess(orBlank, block.pipe(z.string().min(1, message).max(max, tooLong(max))));
}

export function optionalBlock(max: number) {
  return z.preprocess(orBlank, block.pipe(z.string().max(max, tooLong(max))).transform(nullIfEmpty));
}

/** Markdown is kept exactly as written apart from surrounding whitespace (trailing spaces can mean a line break). */
export function markdown(max: number) {
  return z.preprocess(orBlank, z.string().trim().max(max, tooLong(max)));
}

/** A native checkbox posts "on" when ticked and nothing when not. */
export const checkbox = z.preprocess((value) => value === "on" || value === "true" || value === "1", z.boolean());

function toNumber(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value.trim() === "" ? null : Number(value.trim());
  return value;
}

export function optionalInteger(min: number, max: number, message: string) {
  return z.preprocess(toNumber, z.number({ error: message }).int(message).min(min, message).max(max, message).nullable());
}

export function requiredInteger(min: number, max: number, message: string) {
  return z.preprocess(toNumber, z.number({ error: message }).int(message).min(min, message).max(max, message));
}

/** A whole number that falls back to a default when left blank (sort orders). */
export function integerOr(fallback: number, min: number, max: number, message: string) {
  return z.preprocess(
    (value) => toNumber(value) ?? fallback,
    z.number({ error: message }).int(message).min(min, message).max(max, message),
  );
}

export const optionalId = z.preprocess(orNull, z.uuid("Choose an item from the list.").nullable());

export function requiredId(message: string) {
  return z.preprocess(orBlank, z.uuid(message));
}

export function choice<const T extends readonly [string, ...string[]]>(values: T, message: string) {
  return z.preprocess(orBlank, z.enum(values, { error: message }));
}

export function optionalChoice<const T extends readonly [string, ...string[]]>(values: T, message: string) {
  return z.preprocess(orNull, z.enum(values, { error: message }).nullable());
}

/** "2027-01-23", or null when left blank. */
export function optionalDate(message: string) {
  return z.preprocess(orNull, z.iso.date({ error: message }).nullable());
}

const DATETIME_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * A date and time typed in an <input type="datetime-local">. Ghana keeps GMT
 * all year with no daylight saving, so club time is UTC and the value needs
 * no time zone arithmetic.
 */
function clubDateTimeValue(message: string) {
  return z
    .string()
    .regex(DATETIME_LOCAL, message)
    .transform((value) => new Date(`${value}:00Z`))
    .refine((date) => !Number.isNaN(date.getTime()), message);
}

export function clubDateTime(message: string) {
  return z.preprocess(orBlank, clubDateTimeValue(message));
}

/** As clubDateTime, but null when left blank. */
export function optionalClubDateTime(message: string) {
  return z.preprocess(orNull, clubDateTimeValue(message).nullable());
}

/** The value for a datetime-local input showing `date` in club time. */
export function toClubDateTimeInput(date: Date | null | undefined): string {
  return date ? date.toISOString().slice(0, 16) : "";
}

/** A slug as typed: lower-cased; left blank it is filled in from the title by the schema. */
export const slugInput = z.preprocess(
  orBlank,
  z
    .string()
    .trim()
    .toLowerCase()
    .max(MAX_SLUG_LENGTH, "Use a shorter slug."),
);

/** Why a slug cannot be used, or null when it can. */
export function slugProblem(slug: string, reserved: readonly string[] = []): string | null {
  if (!slug) return "Add a URL slug: lowercase letters, numbers and hyphens.";
  if (!isValidSlug(slug)) return "Use lowercase letters, numbers and single hyphens only, for example season-opener-report.";
  if (reserved.includes(slug)) return `"${slug}" is reserved for a site page. Choose another slug.`;
  return null;
}

/** The id of the record a form edits, when it edits one. */
export const recordId = z.object({ id: requiredId("This item could not be found. Reload the page and try again.") });
