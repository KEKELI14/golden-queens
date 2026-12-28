import type { Metadata } from "next";
import { AccessDenied, AdminTable, CELL_CLASS, EmptyState, ListToolbar, PageHeader, Pagination, TableCard } from "@/components/admin/page-parts";
import { getDb } from "@/db/client";
import { listAuditEntries, type AuditRow } from "@/features/admin/audit/repository";
import { actionPrefix, AUDIT_AREA_OPTIONS, AUDIT_AREA_VALUES, AUDIT_AREAS, areaOf, parseAccountFilter } from "@/features/admin/audit/schema";
import { firstParam, parseListParams, type SearchParams } from "@/features/admin/list-params";
import { listAccounts } from "@/features/admin/users/repository";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Audit log" };
export const instant = false;

const BASE_PATH = "/admin/audit";

/** Entries without an actor come from the sign-in page (refused attempts) or the admin:create command. */
function Who({ entry }: { entry: AuditRow }) {
  if (!entry.actorId && !entry.actorEmail) {
    return <span className="text-stone-500">{actionPrefix(entry.action) === "auth" ? "Someone at the sign-in page" : "Server command line"}</span>;
  }
  return (
    <>
      <span className="font-medium text-navy-950">{entry.actorName ?? entry.actorEmail}</span>
      {entry.actorName && entry.actorEmail ? <span className="block break-all text-xs text-stone-500">{entry.actorEmail}</span> : null}
    </>
  );
}

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("audit:view");
  if (!allowed) return <AccessDenied what="the audit log" />;

  const db = getDb();
  const raw = await searchParams;
  const params = parseListParams(raw, AUDIT_AREA_VALUES);
  const accounts = await listAccounts(db);
  const accountId = parseAccountFilter(firstParam(raw.account));
  const account = accounts.find((candidate) => candidate.id === accountId) ?? null;
  const query = { ...params, account: account?.id ?? null };
  const { rows, total, page, pageCount } = await listAuditEntries(db, query);
  const filtered = Boolean(params.q || params.status || account);

  return (
    <>
      <PageHeader
        eyebrow="Club"
        title="Audit log"
        description={
          account
            ? `Everything ${account.name} has done, and every sign-in refused for their account, newest first.`
            : "Every sign-in and every important change in this admin area, newest first. Nobody can edit or delete an entry. Applicants' and subscribers' personal details are never written here."
        }
      />
      <ListToolbar
        basePath={BASE_PATH}
        params={query}
        searchLabel="Search what happened or who did it"
        statuses={AUDIT_AREA_OPTIONS}
        statusLabel="Area"
        filters={[{ name: "account", label: "Account", value: account?.id ?? null, options: accounts.map((item) => ({ value: item.id, label: item.name })) }]}
      />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No entries match" : "Nothing recorded yet"}>
          {filtered ? "Try a different search or clear the filters." : "Sign-ins and changes made in the admin area appear here as they happen."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable caption="Audit log entries, newest first" columns={[{ label: "When" }, { label: "Who" }, { label: "What happened" }, { label: "Area" }]}>
            {rows.map((entry) => {
              const area = areaOf(entry.action);
              return (
                <tr key={entry.id} className="hover:bg-ivory-50">
                  <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{formatAdminDateTime(entry.createdAt)}</td>
                  <td className={CELL_CLASS}>
                    <Who entry={entry} />
                  </td>
                  <td className={CELL_CLASS}>
                    <span className="text-charcoal-800">{entry.summary ?? entry.action}</span>
                    <code className="mt-0.5 block text-xs text-stone-500">{entry.action}</code>
                  </td>
                  <td className={`${CELL_CLASS} text-stone-600`}>{area ? AUDIT_AREAS[area].label : "Other"}</td>
                </tr>
              );
            })}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={query} page={page} pageCount={pageCount} total={total} noun={["entry", "entries"]} />
    </>
  );
}
