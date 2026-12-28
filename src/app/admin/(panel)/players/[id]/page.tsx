import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { ActionButton } from "@/components/admin/action-button";
import { ContentStatusActions } from "@/components/admin/content-status-actions";
import { AccessDenied, ContentStatusBadge, DemoBadge, PageHeader, Panel, StatusBadge } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { recordId } from "@/features/admin/form-input";
import { listImageOptions } from "@/features/admin/media-options";
import { changePlayerStatus, deletePlayer, savePlayer } from "@/features/admin/players/actions";
import { getPlayer, playerFormValues, playerMatchRecords } from "@/features/admin/players/repository";
import { CONSENT_GIVER_LABELS, playerFormItems } from "@/features/admin/players/schema";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Edit player" };
export const instant = false;

export default async function EditPlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await requirePagePermission("team:manage");
  if (!allowed) return <AccessDenied what="player profiles" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const db = getDb();
  const [player, images, records] = await Promise.all([getPlayer(db, parsed.data.id), listImageOptions(db), playerMatchRecords(db, parsed.data.id)]);
  if (!player) notFound();

  const name = `${player.firstName} ${player.lastName}`;
  const giver = player.consentGivenBy === "guardian" || player.consentGivenBy === "player" ? CONSENT_GIVER_LABELS[player.consentGivenBy] : null;

  return (
    <>
      <PageHeader
        eyebrow="Player profile"
        title={name}
        back={{ href: "/admin/players", label: "Players" }}
        description={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <ContentStatusBadge status={player.status} />
            {player.isDemo ? <DemoBadge /> : null}
            {player.publicationConsent ? (
              <StatusBadge tone="success">Consent recorded{player.consentRecordedAt ? ` ${formatAdminDateTime(player.consentRecordedAt)}` : ""}</StatusBadge>
            ) : (
              <StatusBadge tone="warning">No consent on record: cannot be published</StatusBadge>
            )}
            {giver ? <span className="text-sm">Given by {giver.toLowerCase()}</span> : null}
          </div>
        }
        actions={
          <>
            {player.status === "published" ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/team/${player.slug}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                  View on site
                </Link>
              </Button>
            ) : null}
            <ContentStatusActions id={player.id} status={player.status} action={changePlayerStatus} noun="profile" />
          </>
        }
      />

      <ResourceForm
        action={savePlayer}
        items={playerFormItems(images)}
        values={playerFormValues(player)}
        hidden={{ id: player.id }}
        submitLabel={player.status === "published" ? "Save and update the site" : "Save changes"}
        idPrefix="player"
      />

      <Panel title="Delete this profile" className="mt-10 border-crimson-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
            For a player who has left, archive the profile instead: it leaves the site but her match history keeps her name.
            {records.squads + records.events > 0
              ? ` Deleting removes her from ${records.squads} matchday squad${records.squads === 1 ? "" : "s"} and leaves ${records.events} match event${records.events === 1 ? "" : "s"} unnamed.`
              : null}
          </p>
          <ActionButton
            action={deletePlayer}
            payload={{ id: player.id }}
            variant="destructive"
            confirm={{
              title: `Delete ${name}'s profile for good?`,
              description: "The profile and everything in it is removed permanently. This cannot be undone.",
              confirmLabel: "Delete profile",
              destructive: true,
            }}
          >
            Delete profile
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
