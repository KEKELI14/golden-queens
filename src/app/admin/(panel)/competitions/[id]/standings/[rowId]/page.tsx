import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/admin/action-button";
import { AccessDenied, PageHeader } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { deleteStanding, saveStanding } from "@/features/admin/competitions/actions";
import { getCompetition, getStanding, standingFormValues } from "@/features/admin/competitions/repository";
import { STANDING_FORM_ITEMS } from "@/features/admin/competitions/schema";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Edit table row" };
export const instant = false;

const routeParams = z.object({ id: z.uuid(), rowId: z.uuid() });

export default async function EditStandingPage({ params }: { params: Promise<{ id: string; rowId: string }> }) {
  const { allowed } = await requirePagePermission("fixtures:manage");
  if (!allowed) return <AccessDenied what="competitions" />;

  const parsed = routeParams.safeParse(await params);
  if (!parsed.success) notFound();
  const db = getDb();
  const [competition, row] = await Promise.all([getCompetition(db, parsed.data.id), getStanding(db, parsed.data.rowId)]);
  if (!competition || !row || row.competitionId !== competition.id) notFound();

  const back = `/admin/competitions/${competition.id}`;

  return (
    <>
      <PageHeader
        eyebrow={`${competition.name} table`}
        title={row.teamName}
        back={{ href: back, label: competition.name }}
        actions={
          <ActionButton
            action={deleteStanding}
            payload={{ id: row.id }}
            variant="destructive"
            confirm={{
              title: `Remove ${row.teamName} from the table?`,
              description: "The row is deleted. Other rows keep their positions.",
              confirmLabel: "Remove row",
              destructive: true,
            }}
          >
            Remove row
          </ActionButton>
        }
      />
      <ResourceForm
        action={saveStanding}
        items={STANDING_FORM_ITEMS}
        values={standingFormValues(row)}
        hidden={{ id: row.id, competitionId: competition.id }}
        submitLabel={competition.standingsStatus === "published" ? "Save and update the site" : "Save row"}
        idPrefix="standing"
        secondary={
          <Button asChild variant="ghost">
            <Link href={back}>Cancel</Link>
          </Button>
        }
      />
    </>
  );
}
