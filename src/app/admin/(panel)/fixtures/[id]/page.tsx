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
import { listCompetitionOptions } from "@/features/admin/competitions/repository";
import {
  addMatchEvent,
  addSquadMember,
  changeFixtureStatus,
  deleteFixture,
  makeSquadCaptain,
  removeMatchEvent,
  removeSquadMember,
  saveFixture,
} from "@/features/admin/fixtures/actions";
import { fixtureFormValues, getFixture, listEvents, listMatchPlayerOptions, listReportOptions, listSquad, type EventRow, type SquadRow } from "@/features/admin/fixtures/repository";
import { eventFormItems, FIXTURE_STATUS_LABELS, FIXTURE_STATUS_TONES, fixtureFormItems, squadMemberItems } from "@/features/admin/fixtures/schema";
import { recordId } from "@/features/admin/form-input";
import { listImageOptions } from "@/features/admin/media-options";
import { EVENT_LABELS, formatMinute, matchTitle } from "@/features/fixtures/presentation";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Edit fixture" };
export const instant = false;

const ROLE_LABELS = { starter: "Starter", substitute: "Substitute" } as const;

function SquadList({ squad }: { squad: readonly SquadRow[] }) {
  if (squad.length === 0) return <p className="text-sm text-stone-600">No squad recorded. The match page shows a line-up only once one is added.</p>;
  return (
    <ul className="divide-y divide-navy-950/10 rounded-[4px] border border-navy-950/10">
      {squad.map((member) => {
        const shirt = member.shirtNumber ?? member.usualShirtNumber;
        return (
          <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium text-navy-950">
                {shirt ? <span className="mr-2 tabular-nums text-stone-500">#{shirt}</span> : null}
                {member.name}
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <StatusBadge>{ROLE_LABELS[member.role]}</StatusBadge>
                {member.isCaptain ? <StatusBadge tone="info">Captain</StatusBadge> : null}
                {member.playerStatus !== "published" ? <StatusBadge tone="warning">Profile not public: hidden on the site</StatusBadge> : null}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {member.isCaptain ? null : (
                <ActionButton action={makeSquadCaptain} payload={{ id: member.id }} variant="ghost">
                  Make captain
                </ActionButton>
              )}
              <ActionButton
                action={removeSquadMember}
                payload={{ id: member.id }}
                variant="ghost"
                confirm={{ title: `Remove ${member.name} from this squad?`, description: "She is taken off this match's line-up.", confirmLabel: "Remove" }}
              >
                Remove
              </ActionButton>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function eventDetail(event: EventRow): string {
  const who = event.playerName ?? event.subjectName;
  const related = event.relatedPlayerName ? (event.kind === "substitution" ? `replacing ${event.relatedPlayerName}` : `assist: ${event.relatedPlayerName}`) : null;
  return [event.forGoldenQueens ? "Golden Queens" : "Opponent", who, related, event.note].filter(Boolean).join(" · ");
}

function EventList({ events }: { events: readonly EventRow[] }) {
  if (events.length === 0) return <p className="text-sm text-stone-600">No events recorded. Scorers, cards and substitutions are optional.</p>;
  return (
    <ul className="divide-y divide-navy-950/10 rounded-[4px] border border-navy-950/10">
      {events.map((event) => (
        <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-baseline gap-3">
            <span className="w-12 shrink-0 text-right font-display font-semibold tabular-nums text-navy-950">{formatMinute(event.minute, event.addedTime) || "·"}</span>
            <div className="min-w-0">
              <p className="font-medium text-navy-950">{EVENT_LABELS[event.kind]}</p>
              <p className="text-sm text-stone-600">{eventDetail(event)}</p>
            </div>
          </div>
          <ActionButton
            action={removeMatchEvent}
            payload={{ id: event.id }}
            variant="ghost"
            confirm={{ title: "Remove this event?", description: "It is taken off the match page.", confirmLabel: "Remove" }}
          >
            Remove
          </ActionButton>
        </li>
      ))}
    </ul>
  );
}

export default async function EditFixturePage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await requirePagePermission("fixtures:manage");
  if (!allowed) return <AccessDenied what="fixtures and results" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const db = getDb();
  const fixture = await getFixture(db, parsed.data.id);
  if (!fixture) notFound();

  const [competitions, images, articles, players, squad, events] = await Promise.all([
    listCompetitionOptions(db),
    listImageOptions(db),
    listReportOptions(db),
    listMatchPlayerOptions(db, fixture),
    listSquad(db, fixture.id),
    listEvents(db, fixture.id),
  ]);
  const hidden = { fixtureId: fixture.id };

  return (
    <>
      <PageHeader
        eyebrow={formatAdminDateTime(fixture.kickoffAt)}
        title={matchTitle(fixture)}
        back={{ href: "/admin/fixtures", label: "Fixtures and results" }}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <ContentStatusBadge status={fixture.publishStatus} />
            <StatusBadge tone={FIXTURE_STATUS_TONES[fixture.status]}>{FIXTURE_STATUS_LABELS[fixture.status]}</StatusBadge>
            {fixture.isDemo ? <DemoBadge /> : null}
          </div>
        }
        actions={
          <>
            {fixture.publishStatus === "published" ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/fixtures/${fixture.slug}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                  View on site
                </Link>
              </Button>
            ) : null}
            <ContentStatusActions id={fixture.id} status={fixture.publishStatus} action={changeFixtureStatus} noun="fixture" />
          </>
        }
      />

      <ResourceForm
        action={saveFixture}
        items={fixtureFormItems({ competitions, images, articles })}
        values={fixtureFormValues(fixture)}
        hidden={{ id: fixture.id }}
        submitLabel={fixture.publishStatus === "published" ? "Save and update the site" : "Save changes"}
        idPrefix="fixture"
      />

      <div className="mt-10 grid items-start gap-8 xl:grid-cols-2">
        <Panel title="Matchday squad">
          <SquadList squad={squad} />
          <h3 className="mt-6 font-display text-base font-semibold text-navy-950">Add a player</h3>
          {players.length === 0 ? (
            <p className="mt-2 text-sm text-stone-600">
              Add player profiles first. {fixture.isDemo ? "A demonstration match lists demonstration players only." : "Demonstration players cannot be put in a real match."}
            </p>
          ) : (
            <div className="mt-3">
              <ResourceForm action={addSquadMember} items={squadMemberItems(players)} values={{ role: "starter" }} hidden={hidden} submitLabel="Add to squad" resetOnSuccess idPrefix="squad" />
            </div>
          )}
        </Panel>

        <Panel title="Match events">
          <EventList events={events} />
          <h3 className="mt-6 font-display text-base font-semibold text-navy-950">Record an event</h3>
          <div className="mt-3">
            <ResourceForm action={addMatchEvent} items={eventFormItems(players)} values={{ side: "club" }} hidden={hidden} submitLabel="Record event" resetOnSuccess idPrefix="event" />
          </div>
        </Panel>
      </div>

      <Panel title="Delete this fixture" className="mt-10 border-crimson-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
            For a match that will not be played, set its status to Cancelled instead, so the record stays. Deleting removes the fixture with its squad and events.
          </p>
          <ActionButton
            action={deleteFixture}
            payload={{ id: fixture.id }}
            variant="destructive"
            confirm={{
              title: `Delete the match against ${fixture.opponentName}?`,
              description: "The fixture, its squad and its events are removed permanently. This cannot be undone.",
              confirmLabel: "Delete fixture",
              destructive: true,
            }}
          >
            Delete fixture
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
