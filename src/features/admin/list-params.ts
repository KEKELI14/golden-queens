/*
 * Search, filter and pagination for admin lists, kept in the URL
 * (?q=&status=&page=) so a filtered list can be bookmarked, shared or
 * reloaded, and works without JavaScript.
 */

export const PAGE_SIZE = 25;
export const MAX_QUERY_LENGTH = 100;
const MAX_PAGE = 10_000;

export type SearchParams = Record<string, string | string[] | undefined>;

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** A type alias rather than an interface, so it can be passed wherever a ListQuery is expected. */
export type ListParams<Status extends string> = {
  q: string;
  status: Status | null;
  page: number;
};

export function parseListParams<Status extends string>(
  params: SearchParams,
  statuses: readonly Status[] = [],
): ListParams<Status> {
  const q = (firstParam(params.q) ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);
  const rawStatus = firstParam(params.status);
  const status = statuses.find((value) => value === rawStatus) ?? null;
  const pageNumber = Number(firstParam(params.page));
  const page = Number.isInteger(pageNumber) && pageNumber >= 1 ? Math.min(pageNumber, MAX_PAGE) : 1;
  return { q, status, page };
}

/** Escapes LIKE wildcards so a search for "50%" matches the text, not everything. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export function containsPattern(value: string): string {
  return `%${escapeLike(value)}%`;
}

export function pageCount(total: number, pageSize: number = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function offsetFor(page: number, pageSize: number = PAGE_SIZE): number {
  return (Math.max(1, page) - 1) * pageSize;
}

/** The filters of a list URL: q, status and page, plus any filter a list adds (such as consent). */
export type ListQuery = Readonly<Record<string, string | number | null | undefined>>;

/** A list URL with the current filters, changing only what `changes` names; defaults are left out of the URL. */
export function listHref(basePath: string, current: ListQuery, changes: ListQuery = {}): string {
  const next = { ...current, ...changes };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (value === null || value === undefined || value === "") continue;
    if (key === "page" && Number(value) <= 1) continue;
    query.set(key, String(value));
  }
  const search = query.toString();
  return search ? `${basePath}?${search}` : basePath;
}

export interface Page<Row> {
  rows: Row[];
  total: number;
  page: number;
  pageCount: number;
}
