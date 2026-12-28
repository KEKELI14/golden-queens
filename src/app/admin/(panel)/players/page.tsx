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
import { optionsFrom } from "@/features/admin/form-fields";
import { firstParam, parseListParams, type SearchParams } from "@/features/admin/list-params";
import { listAdminPlayers } from "@/features/admin/players/repository";
import { SQUADS } from "@/features/admin/players/schema";
import { POSITION_LABELS, SQUAD_LABELS } from "@/features/players/labels";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate } from "@/lib/format";

export const metadata: Metadata = { title: "Players" };
export const instant = false;

const BASE_PATH = "/admin/players";

export default async function PlayersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("team:manage");
  if (!allowed) return <AccessDenied what="player profiles" />;

  const query = await searchParams;
  const squad = SQUADS.find((value) => value === firstParam(query.squad)) ?? null;
  const params = { ...parseListParams(query, CONTENT_STATUSES), squad };
  const { rows, total, page, pageCount } = await listAdminPlayers(getDb(), params);
  const filtered = Boolean(params.q || params.status || params.squad);

  return (
    <>
      <PageHeader
        eyebrow="Team and matches"
        title="Players"
        description="Squad profiles. A profile appears on the site only once it is published, and it can only be published with consent on record."
        actions={
          <Button asChild variant="navy">
            <Link href={`${BASE_PATH}/new`}>
              <Plus aria-hidden />
              New player
            </Link>
          </Button>
        }
      />
      <ListToolbar
        basePath={BASE_PATH}
        params={params}
        searchLabel="Search names"
        statuses={CONTENT_STATUS_FILTERS}
        filters={[{ name: "squad", label: "Squad", value: params.squad, options: optionsFrom(SQUAD_LABELS) }]}
      />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No players match" : "No player profiles yet"}>
          {filtered
            ? "Try a different search or clear the filters."
            : "Add a profile for each registered player. Profiles stay private drafts until consent is recorded and they are published."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable caption="Player profiles by squad and position" columns={[{ label: "Player" }, { label: "Squad" }, { label: "Consent" }, { label: "Status" }, { label: "Last edited" }]}>
            {rows.map((player) => (
              <tr key={player.id} className="hover:bg-ivory-50">
                <td className={CELL_CLASS}>
                  <RowLink
                    href={`${BASE_PATH}/${player.id}`}
                    detail={[player.shirtNumber ? `#${player.shirtNumber}` : null, POSITION_LABELS[player.position]].filter(Boolean).join(" · ")}
                  >
                    {player.firstName} {player.lastName}
                    {player.knownAs ? <span className="font-normal text-stone-500"> ({player.knownAs})</span> : null}
                  </RowLink>
                </td>
                <td className={`${CELL_CLASS} text-stone-600`}>{SQUAD_LABELS[player.squad]}</td>
                <td className={CELL_CLASS}>
                  {player.publicationConsent ? (
                    <StatusBadge tone="success">{player.consentGivenBy === "guardian" ? "Guardian consent" : "Player consent"}</StatusBadge>
                  ) : (
                    <StatusBadge tone="warning">Not recorded</StatusBadge>
                  )}
                </td>
                <td className={CELL_CLASS}>
                  <div className="flex flex-wrap gap-1.5">
                    <ContentStatusBadge status={player.status} />
                    {player.isDemo ? <DemoBadge /> : null}
                  </div>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{formatAdminDate(player.updatedAt)}</td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["player", "players"]} />
    </>
  );
}
