import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { ActionButton } from "@/components/admin/action-button";
import { ContentStatusActions } from "@/components/admin/content-status-actions";
import { AccessDenied, AdminTable, CELL_CLASS, ContentStatusBadge, DemoBadge, EmptyState, PageHeader, Panel, RowLink, StatusBadge, TableCard } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { changeTableStatus, deleteCompetition, saveCompetition, saveStanding } from "@/features/admin/competitions/actions";
import { competitionFixtureCount, competitionFormValues, getCompetition, listStandings } from "@/features/admin/competitions/repository";
import { COMPETITION_FORM_ITEMS, STANDING_FORM_ITEMS } from "@/features/admin/competitions/schema";
import { recordId } from "@/features/admin/form-input";
import { COMPETITION_KIND_LABELS } from "@/features/fixtures/presentation";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Edit competition" };
export const instant = false;

const FIGURES = ["played", "won", "drawn", "lost", "goalsFor", "goalsAgainst", "points"] as const;
const FIGURE_LABELS = ["P", "W", "D", "L", "GF", "GA", "Pts"];

/** In the narrow side panel every field takes the full width. */
const ADD_ROW_ITEMS = STANDING_FORM_ITEMS.map((item) => (item.kind === "section" ? item : { ...item, width: "full" as const }));

export default async function EditCompetitionPage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await requirePagePermission("fixtures:manage");
  if (!allowed) return <AccessDenied what="competitions" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const db = getDb();
  const [competition, rows, fixtureCount] = await Promise.all([
    getCompetition(db, parsed.data.id),
    listStandings(db, parsed.data.id),
    competitionFixtureCount(db, parsed.data.id),
  ]);
  if (!competition) notFound();

  const nextPosition = rows.reduce((highest, row) => Math.max(highest, row.position), 0) + 1;

  return (
    <>
      <PageHeader
        eyebrow={[COMPETITION_KIND_LABELS[competition.kind], competition.season].filter(Boolean).join(" · ")}
        title={competition.name}
        back={{ href: "/admin/competitions", label: "Competitions" }}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Table:</span>
            <ContentStatusBadge status={competition.standingsStatus} />
            {competition.isDemo ? <DemoBadge /> : null}
          </div>
        }
        actions={
          <>
            {competition.standingsStatus === "published" ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/fixtures/tables" target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                  View tables
                </Link>
              </Button>
            ) : null}
            <ContentStatusActions id={competition.id} status={competition.standingsStatus} action={changeTableStatus} noun="table" />
          </>
        }
      />

      <ResourceForm action={saveCompetition} items={COMPETITION_FORM_ITEMS} values={competitionFormValues(competition)} hidden={{ id: competition.id }} submitLabel="Save changes" idPrefix="competition" />

      <div className="mt-10 grid items-start gap-8 2xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-labelledby="table-heading" className="min-w-0">
          <h2 id="table-heading" className="mb-3 font-display text-lg font-semibold text-navy-950">
            Table
          </h2>
          {rows.length === 0 ? (
            <EmptyState title="No rows yet">Add each team as the official table lists it, then publish the table.</EmptyState>
          ) : (
            <TableCard>
              <div className="overflow-x-auto">
                <AdminTable caption={`${competition.name} table, by position`} columns={[{ label: "Pos" }, { label: "Team" }, ...FIGURE_LABELS.map((label) => ({ label }))]}>
                  {rows.map((row) => (
                    <tr key={row.id} className={row.isGoldenQueens ? "bg-gold-50/60" : "hover:bg-ivory-50"}>
                      <td className={`${CELL_CLASS} tabular-nums`}>{row.position}</td>
                      <td className={CELL_CLASS}>
                        <RowLink href={`/admin/competitions/${competition.id}/standings/${row.id}`} detail={row.note ?? undefined}>
                          {row.teamName}
                        </RowLink>
                        {row.isGoldenQueens ? (
                          <span className="mt-1 block">
                            <StatusBadge tone="info">Golden Queens</StatusBadge>
                          </span>
                        ) : null}
                      </td>
                      {FIGURES.map((key) => (
                        <td key={key} className={`${CELL_CLASS} tabular-nums text-stone-700`}>
                          {row[key]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </AdminTable>
              </div>
            </TableCard>
          )}
        </section>

        <Panel title="Add a row">
          <ResourceForm
            action={saveStanding}
            items={ADD_ROW_ITEMS}
            values={{ position: nextPosition }}
            hidden={{ competitionId: competition.id }}
            submitLabel="Add row"
            resetOnSuccess
            idPrefix="standing"
          />
        </Panel>
      </div>

      <Panel title="Delete this competition" className="mt-10 border-crimson-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
            Deleting removes the competition and its table.
            {fixtureCount > 0 ? ` ${fixtureCount} fixture${fixtureCount === 1 ? "" : "s"} name${fixtureCount === 1 ? "s" : ""} it and will show no competition afterwards.` : null}
          </p>
          <ActionButton
            action={deleteCompetition}
            payload={{ id: competition.id }}
            variant="destructive"
            confirm={{
              title: `Delete ${competition.name}?`,
              description: "The competition and its table are removed permanently. This cannot be undone.",
              confirmLabel: "Delete competition",
              destructive: true,
            }}
          >
            Delete competition
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
