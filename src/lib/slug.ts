/**
 * Slugs appear in public URLs (/team/<slug>): lowercase words joined by single
 * hyphens. The database enforces the same pattern (it is inlined into CHECK
 * constraints, so keep it free of quotes), and route handlers use
 * `isValidSlug` to reject malformed URLs before touching the database.
 *
 * No imports: the Drizzle schema imports this file by relative path.
 */
export const SLUG_PATTERN = "^[a-z0-9]+(-[a-z0-9]+)*$";

/** Generous cap for URL parameters; real slugs are far shorter. */
export const MAX_SLUG_LENGTH = 120;

const slugRegex = new RegExp(SLUG_PATTERN);

export function isValidSlug(value: string): boolean {
  return value.length > 0 && value.length <= MAX_SLUG_LENGTH && slugRegex.test(value);
}

/** Longest slug the admin suggests from a title; long titles are cut at a word boundary. */
export const SUGGESTED_SLUG_LENGTH = 80;

/**
 * A URL slug from free text ("Golden Queens 2:1 Accra Ladies!" becomes
 * "golden-queens-2-1-accra-ladies"). Accents are dropped, anything else that
 * is not a letter or digit becomes a hyphen. May return "" for text with no
 * Latin letters or digits; callers then ask for a slug explicitly.
 */
export function slugify(value: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= SUGGESTED_SLUG_LENGTH) return slug;
  const cut = slug.slice(0, SUGGESTED_SLUG_LENGTH);
  const lastHyphen = cut.lastIndexOf("-");
  return (lastHyphen > 0 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/, "");
}
