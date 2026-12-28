import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import {
  AccessDenied,
  AdminTable,
  CELL_CLASS,
  ContentStatusBadge,
  DemoBadge,
  EmptyState,
  ListToolbar,
  PageHeader,
  Pagination,
  RowLink,
  StatusBadge,
  TableCard,
} from "@/components/admin/page-parts";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { CONTENT_STATUS_FILTERS, CONTENT_STATUSES } from "@/features/admin/content-status";
import { parseListParams, type SearchParams } from "@/features/admin/list-params";
import { listAdminStaff } from "@/features/admin/staff/repository";
import { STAFF_DEPARTMENT_LABELS } from "@/features/staff/labels";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate } from "@/lib/format";

export const metadata: Metadata = { title: "Technical team" };
export const instant = false;

const BASE_PATH = "/admin/staff";

export default async function StaffPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("team:manage");
  if (!allowed) return <AccessDenied what="the technical team" />;

  const params = parseListParams(await searchParams, CONTENT_STATUSES);
  const { rows, total, page, pageCount } = await listAdminStaff(getDb(), params);
  const filtered = Boolean(params.q || params.status);

  return (
    <>
      <PageHeader
        eyebrow="Team and matches"
        title="Technical team"
        description="Coaches, specialists and club staff. A profile appears on the site only once it is published, and it can only be published with their consent on record."
        actions={
          <Button asChild variant="navy">
            <Link href={`${BASE_PATH}/new`}>
              <Plus aria-hidden />
              New staff member
            </Link>
          </Button>
        }
      />
      <ListToolbar basePath={BASE_PATH} params={params} searchLabel="Search names and roles" statuses={CONTENT_STATUS_FILTERS} />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No staff match" : "No staff profiles yet"}>
          {filtered
            ? "Try a different search or clear the filters."
            : "Add each confirmed appointment. Profiles stay private drafts until consent is recorded and they are published."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable caption="Technical team by department" columns={[{ label: "Name" }, { label: "Department" }, { label: "Consent" }, { label: "Status" }, { label: "Last edited" }]}>
            {rows.map((member) => (
              <tr key={member.id} className="hover:bg-ivory-50">
                <td className={CELL_CLASS}>
                  <RowLink href={`${BASE_PATH}/${member.id}`} detail={member.roleTitle}>
                    {member.name}
                  </RowLink>
                </td>
                <td className={`${CELL_CLASS} text-stone-600`}>{STAFF_DEPARTMENT_LABELS[member.department]}</td>
                <td className={CELL_CLASS}>
                  {member.publicationConsent ? <StatusBadge tone="success">Recorded</StatusBadge> : <StatusBadge tone="warning">Not recorded</StatusBadge>}
                </td>
                <td className={CELL_CLASS}>
                  <div className="flex flex-wrap gap-1.5">
                    <ContentStatusBadge status={member.status} />
                    {member.isDemo ? <DemoBadge /> : null}
                  </div>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{formatAdminDate(member.updatedAt)}</td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["staff member", "staff members"]} />
    </>
  );
}
