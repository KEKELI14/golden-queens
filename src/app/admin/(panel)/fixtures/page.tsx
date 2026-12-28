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
import { listAdminFixtures } from "@/features/admin/fixtures/repository";
import { FIXTURE_STATUS_LABELS, FIXTURE_STATUS_TONES, FIXTURE_STATUSES } from "@/features/admin/fixtures/schema";
import { optionsFrom } from "@/features/admin/form-fields";
import { firstParam, parseListParams, type SearchParams } from "@/features/admin/list-params";
import { matchTitle, VENUE_SIDE_LABELS } from "@/features/fixtures/presentation";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate, formatKickoffTime } from "@/lib/format";

export const metadata: Metadata = { title: "Fixtures and results" };
export const instant = false;

const BASE_PATH = "/admin/fixtures";

export default async function FixturesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("fixtures:manage");
  if (!allowed) return <AccessDenied what="fixtures and results" />;

  const query = await searchParams;
  const match = FIXTURE_STATUSES.find((value) => value === firstParam(query.match)) ?? null;
  const params = { ...parseListParams(query, CONTENT_STATUSES), match };
  const { rows, total, page, pageCount } = await listAdminFixtures(getDb(), params);
  const filtered = Boolean(params.q || params.status || params.match);

  return (
    <>
      <PageHeader
        eyebrow="Team and matches"
        title="Fixtures and results"
        description="Every match, newest first. A fixture shows on the site once it is published; record the score when the match is played."
        actions={
          <Button asChild variant="navy">
            <Link href={`${BASE_PATH}/new`}>
              <Plus aria-hidden />
              New fixture
            </Link>
          </Button>
        }
      />
      <ListToolbar
        basePath={BASE_PATH}
        params={params}
        searchLabel="Search opponents and rounds"
        statuses={CONTENT_STATUS_FILTERS}
        filters={[{ name: "match", label: "Match status", value: params.match, options: optionsFrom(FIXTURE_STATUS_LABELS) }]}
      />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No fixtures match" : "No fixtures yet"}>
          {filtered ? "Try a different search or clear the filters." : "Add matches once they are confirmed with the organiser or the other club."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable caption="Fixtures and results, newest kick-off first" columns={[{ label: "Date" }, { label: "Match" }, { label: "Result" }, { label: "On the site" }]}>
            {rows.map((fixture) => (
              <tr key={fixture.id} className="hover:bg-ivory-50">
                <td className={`${CELL_CLASS} whitespace-nowrap`}>
                  <span className="font-medium text-navy-950">{formatAdminDate(fixture.kickoffAt)}</span>
                  <span className="block text-sm text-stone-500">{formatKickoffTime(fixture.kickoffAt, fixture.kickoffTimeTbc)}</span>
                </td>
                <td className={CELL_CLASS}>
                  <RowLink
                    href={`${BASE_PATH}/${fixture.id}`}
                    detail={[fixture.competitionName ?? "Friendly", fixture.round, VENUE_SIDE_LABELS[fixture.venueSide]].filter(Boolean).join(" · ")}
                  >
                    {matchTitle(fixture)}
                  </RowLink>
                </td>
                <td className={CELL_CLASS}>
                  <div className="flex flex-wrap items-center gap-2">
                    {fixture.goalsFor !== null && fixture.goalsAgainst !== null ? (
                      <span className="font-display text-base font-semibold tabular-nums text-navy-950">
                        <span className="sr-only">Golden Queens </span>
                        {fixture.goalsFor}
                        <span aria-hidden> - </span>
                        <span className="sr-only">, {fixture.opponentName} </span>
                        {fixture.goalsAgainst}
                      </span>
                    ) : null}
                    <StatusBadge tone={FIXTURE_STATUS_TONES[fixture.status]}>{FIXTURE_STATUS_LABELS[fixture.status]}</StatusBadge>
                  </div>
                </td>
                <td className={CELL_CLASS}>
                  <div className="flex flex-wrap gap-1.5">
                    <ContentStatusBadge status={fixture.publishStatus} />
                    {fixture.isDemo ? <DemoBadge /> : null}
                  </div>
                </td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["fixture", "fixtures"]} />
    </>
  );
}
