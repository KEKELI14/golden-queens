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
  TableCard,
} from "@/components/admin/page-parts";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listAdminCompetitions } from "@/features/admin/competitions/repository";
import { CONTENT_STATUS_LABELS, CONTENT_STATUSES } from "@/features/admin/content-status";
import { parseListParams, type SearchParams } from "@/features/admin/list-params";
import { COMPETITION_KIND_LABELS } from "@/features/fixtures/presentation";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate } from "@/lib/format";

export const metadata: Metadata = { title: "Competitions" };
export const instant = false;

const BASE_PATH = "/admin/competitions";
const TABLE_FILTERS = CONTENT_STATUSES.map((value) => ({ value, label: `Table ${CONTENT_STATUS_LABELS[value].toLowerCase()}` }));

export default async function CompetitionsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("fixtures:manage");
  if (!allowed) return <AccessDenied what="competitions" />;

  const params = parseListParams(await searchParams, CONTENT_STATUSES);
  const { rows, total, page, pageCount } = await listAdminCompetitions(getDb(), params);
  const filtered = Boolean(params.q || params.status);

  return (
    <>
      <PageHeader
        eyebrow="Team and matches"
        title="Competitions"
        description="Leagues, cups and tournaments the club plays in. A competition's name shows on its fixtures at once; its table shows only once you publish it."
        actions={
          <Button asChild variant="navy">
            <Link href={`${BASE_PATH}/new`}>
              <Plus aria-hidden />
              New competition
            </Link>
          </Button>
        }
      />
      <ListToolbar basePath={BASE_PATH} params={params} searchLabel="Search competitions" statuses={TABLE_FILTERS} />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No competitions match" : "No competitions yet"}>
          {filtered ? "Try a different search or clear the filters." : "Add a competition once the club's entry is confirmed by its organiser."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable caption="Competitions, newest season first" columns={[{ label: "Competition" }, { label: "Fixtures" }, { label: "Table" }, { label: "Correct on" }]}>
            {rows.map((competition) => (
              <tr key={competition.id} className="hover:bg-ivory-50">
                <td className={CELL_CLASS}>
                  <RowLink href={`${BASE_PATH}/${competition.id}`} detail={[COMPETITION_KIND_LABELS[competition.kind], competition.season].filter(Boolean).join(" · ")}>
                    {competition.name}
                  </RowLink>
                </td>
                <td className={`${CELL_CLASS} tabular-nums text-stone-600`}>{competition.fixtureCount}</td>
                <td className={CELL_CLASS}>
                  <div className="flex flex-wrap gap-1.5">
                    <ContentStatusBadge status={competition.standingsStatus} />
                    {competition.isDemo ? <DemoBadge /> : null}
                  </div>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{competition.standingsAsOf ? formatAdminDate(competition.standingsAsOf) : "Not set"}</td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["competition", "competitions"]} />
    </>
  );
}
