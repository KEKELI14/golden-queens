import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Search, ShieldAlert } from "lucide-react";
import { cn } from "cn";
import { controlClass } from "@/components/forms/form-controls";
import { Button } from "@/components/ui/button";
import { listHref, type ListParams, type ListQuery } from "@/features/admin/list-params";

/* Building blocks shared by every admin page. All server components. */

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  back?: { href: string; label: string };
}

export function PageHeader({ title, description, eyebrow, actions, back }: PageHeaderProps) {
  return (
    <header className="mb-8 border-b border-navy-950/10 pb-6">
      {back ? (
        <Link
          href={back.href}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:text-navy-950"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow ? <p className="text-xs font-semibold tracking-[0.16em] text-gold-700 uppercase">{eyebrow}</p> : null}
          <h1 className="font-display text-2xl font-semibold tracking-tight text-balance text-navy-950 sm:text-3xl">{title}</h1>
          {description ? <div className="mt-2 max-w-3xl text-[0.95rem] leading-relaxed text-stone-600">{description}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "demo";

const TONE_CLASS: Record<BadgeTone, string> = {
  neutral: "bg-stone-200/70 text-charcoal-800 ring-stone-300",
  success: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  warning: "bg-gold-50 text-gold-900 ring-gold-200",
  danger: "bg-crimson-50 text-crimson-800 ring-crimson-200",
  info: "bg-navy-50 text-navy-800 ring-navy-200",
  demo: "bg-white text-crimson-700 ring-crimson-300 border-dashed",
};

export function StatusBadge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[3px] px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        TONE_CLASS[tone],
      )}
    >
      {children}
    </span>
  );
}

const CONTENT_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  published: { label: "Published", tone: "success" },
  archived: { label: "Archived", tone: "warning" },
};

export function ContentStatusBadge({ status }: { status: string }) {
  const known = CONTENT_STATUS[status] ?? { label: status, tone: "neutral" as const };
  return <StatusBadge tone={known.tone}>{known.label}</StatusBadge>;
}

export function DemoBadge() {
  return <StatusBadge tone="demo">Demo</StatusBadge>;
}

export function AccessDenied({ what }: { what: string }) {
  return (
    <div className="mx-auto max-w-xl rounded-[4px] border border-navy-950/10 bg-white p-8 text-center shadow-sm">
      <ShieldAlert aria-hidden className="mx-auto size-10 text-crimson-600" />
      <h1 className="mt-4 font-display text-xl font-semibold text-navy-950">You do not have access to {what}</h1>
      <p className="mt-2 text-sm leading-relaxed text-stone-600">
        Your role does not include this part of the admin area. If you need it, ask a super administrator to change your role.
      </p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/admin">Back to the dashboard</Link>
      </Button>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[4px] border border-dashed border-navy-950/20 bg-white/60 px-6 py-14 text-center">
      <h2 className="font-display text-lg font-semibold text-navy-950">{title}</h2>
      {children ? <div className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-stone-600">{children}</div> : null}
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}

/** A white card around a table, scrolling sideways on small screens rather than squashing columns. */
export function TableCard({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <div className="overflow-hidden rounded-[4px] border border-navy-950/10 bg-white shadow-[0_1px_2px_rgb(4_10_28/0.04)]">
      {caption ? <p className="border-b border-navy-950/10 px-4 py-3 text-sm text-stone-600">{caption}</p> : null}
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

export interface TableColumn {
  label: string;
  /** Hide the heading text visually (an actions column), keeping it for screen readers. */
  srOnly?: boolean;
  className?: string;
}

/** The table inside a TableCard: a screen-reader caption, a quiet header row and divided rows. */
export function AdminTable({ caption, columns, children }: { caption: string; columns: readonly TableColumn[]; children: ReactNode }) {
  return (
    <table className="w-full min-w-[40rem] text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="border-b border-navy-950/10 bg-ivory-100/70">
        <tr>
          {columns.map((column) => (
            <th
              key={column.label}
              scope="col"
              className={cn("px-4 py-3 text-xs font-semibold tracking-[0.12em] whitespace-nowrap text-stone-500 uppercase", column.className)}
            >
              {column.srOnly ? <span className="sr-only">{column.label}</span> : column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-navy-950/[0.07]">{children}</tbody>
    </table>
  );
}

/** Standard padding for a table cell. */
export const CELL_CLASS = "px-4 py-3.5 align-top";

/** The main link in a table row: the record's name, opening its page. */
export function RowLink({ href, children, detail }: { href: string; children: ReactNode; detail?: ReactNode }) {
  return (
    <div className="min-w-0">
      <Link href={href} className="font-semibold text-navy-950 underline-offset-4 hover:text-navy-700 hover:underline">
        {children}
      </Link>
      {detail ? <div className="mt-0.5 truncate text-xs text-stone-500">{detail}</div> : null}
    </div>
  );
}

export interface ExtraFilter {
  name: string;
  label: string;
  value: string | null;
  options: readonly { value: string; label: string }[];
}

interface ListToolbarProps<Status extends string> {
  basePath: string;
  params: ListParams<Status>;
  searchLabel: string;
  statuses?: readonly { value: Status; label: string }[];
  statusLabel?: string;
  /** Further dropdown filters, kept in the URL under their own names. */
  filters?: readonly ExtraFilter[];
}

/** Search and filter as a plain GET form: the result is a URL that can be shared or reloaded. */
export function ListToolbar<Status extends string>({
  basePath,
  params,
  searchLabel,
  statuses,
  statusLabel = "Status",
  filters = [],
}: ListToolbarProps<Status>) {
  const filtered = Boolean(params.q || params.status || filters.some((filter) => filter.value));
  return (
    <form method="get" action={basePath} role="search" className="mb-5 flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1">
        <label htmlFor="list-q" className="mb-1.5 block text-sm font-semibold text-navy-950">
          {searchLabel}
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-stone-400" />
          <input id="list-q" name="q" type="search" defaultValue={params.q} maxLength={100} className={cn(controlClass, "h-11 pl-10")} />
        </div>
      </div>
      {statuses ? (
        <div className="w-48">
          <label htmlFor="list-status" className="mb-1.5 block text-sm font-semibold text-navy-950">
            {statusLabel}
          </label>
          <select id="list-status" name="status" defaultValue={params.status ?? ""} className={cn(controlClass, "h-11 cursor-pointer")}>
            <option value="">All</option>
            {statuses.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {filters.map((filter) => (
        <div key={filter.name} className="w-48">
          <label htmlFor={`list-${filter.name}`} className="mb-1.5 block text-sm font-semibold text-navy-950">
            {filter.label}
          </label>
          <select id={`list-${filter.name}`} name={filter.name} defaultValue={filter.value ?? ""} className={cn(controlClass, "h-11 cursor-pointer")}>
            <option value="">All</option>
            {filter.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ))}
      <Button type="submit" variant="navy" className="h-11">
        Apply
      </Button>
      {filtered ? (
        <Button asChild variant="ghost" className="h-11">
          <Link href={basePath}>Clear</Link>
        </Button>
      ) : null}
    </form>
  );
}

interface PaginationProps {
  basePath: string;
  params: ListQuery;
  page: number;
  pageCount: number;
  total: number;
  noun: [singular: string, plural: string];
}

export function Pagination({ basePath, params, page, pageCount, total, noun }: PaginationProps) {
  const label = `${total.toLocaleString("en-GB")} ${total === 1 ? noun[0] : noun[1]}`;
  return (
    <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-stone-600">
      <p>
        {label}
        {pageCount > 1 ? `, page ${page} of ${pageCount}` : null}
      </p>
      {pageCount > 1 ? (
        <div className="flex gap-2">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={listHref(basePath, params, { page: page - 1 })} rel="prev">
                <ChevronLeft aria-hidden />
                Previous
              </Link>
            </Button>
          ) : null}
          {page < pageCount ? (
            <Button asChild variant="outline" size="sm">
              <Link href={listHref(basePath, params, { page: page + 1 })} rel="next">
                Next
                <ChevronRight aria-hidden />
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}

/** A labelled value in a detail view, for read-only facts such as a submission's contact details. */
export function DetailList({ items, columns = 2 }: { items: readonly { label: string; value: ReactNode }[]; columns?: 1 | 2 }) {
  return (
    <dl className={cn("grid gap-x-8 gap-y-5", columns === 2 && "sm:grid-cols-2")}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs font-semibold tracking-[0.12em] text-stone-500 uppercase">{item.label}</dt>
          <dd className="mt-1 text-[0.95rem] leading-relaxed break-words whitespace-pre-line text-navy-950">
            {item.value === null || item.value === undefined || item.value === "" ? (
              <span className="text-stone-400">Not given</span>
            ) : (
              item.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Panel({ title, children, className, actions }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={cn("rounded-[4px] border border-navy-950/10 bg-white p-5 shadow-[0_1px_2px_rgb(4_10_28/0.04)] sm:p-6", className)}>
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title ? <h2 className="font-display text-base font-semibold text-navy-950">{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}
