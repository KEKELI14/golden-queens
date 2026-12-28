import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AccessDenied, AdminTable, CELL_CLASS, ContentStatusBadge, DemoBadge, EmptyState, ListToolbar, PageHeader, Pagination, RowLink, TableCard } from "@/components/admin/page-parts";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { CONTENT_STATUS_FILTERS, CONTENT_STATUSES } from "@/features/admin/content-status";
import { listAdminMilestones } from "@/features/admin/history/repository";
import { parseListParams, type SearchParams } from "@/features/admin/list-params";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate, formatMilestoneDate } from "@/lib/format";

export const metadata: Metadata = { title: "Club history" };
export const instant = false;

const BASE_PATH = "/admin/history";
const SUMMARY_PREVIEW = 90;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("club:manage");
  if (!allowed) return <AccessDenied what="the club history" />;

  const params = parseListParams(await searchParams, CONTENT_STATUSES);
  const { rows, total, page, pageCount } = await listAdminMilestones(getDb(), params);
  const filtered = Boolean(params.q || params.status);

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Club history"
        description="Milestones for the timeline on the club page. The founding is built into the page; add later milestones here once they are confirmed."
        actions={
          <Button asChild variant="navy">
            <Link href={`${BASE_PATH}/new`}>
              <Plus aria-hidden />
              New milestone
            </Link>
          </Button>
        }
      />
      <ListToolbar basePath={BASE_PATH} params={params} searchLabel="Search milestones" statuses={CONTENT_STATUS_FILTERS} />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No milestones match" : "No milestones yet"}>
          {filtered ? "Try a different search or clear the filters." : "The timeline shows the founding on its own until the first confirmed milestone is published."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable caption="Club milestones, newest first" columns={[{ label: "When" }, { label: "Milestone" }, { label: "Status" }, { label: "Last edited" }]}>
            {rows.map((milestone) => (
              <tr key={milestone.id} className="hover:bg-ivory-50">
                <td className={`${CELL_CLASS} whitespace-nowrap font-medium text-navy-950`}>{formatMilestoneDate(milestone.year, milestone.month)}</td>
                <td className={CELL_CLASS}>
                  <RowLink
                    href={`${BASE_PATH}/${milestone.id}`}
                    detail={milestone.summary ? milestone.summary.slice(0, SUMMARY_PREVIEW) + (milestone.summary.length > SUMMARY_PREVIEW ? "…" : "") : undefined}
                  >
                    {milestone.title}
                  </RowLink>
                </td>
                <td className={CELL_CLASS}>
                  <div className="flex flex-wrap gap-1.5">
                    <ContentStatusBadge status={milestone.status} />
                    {milestone.isDemo ? <DemoBadge /> : null}
                  </div>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{formatAdminDate(milestone.updatedAt)}</td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["milestone", "milestones"]} />
    </>
  );
}
