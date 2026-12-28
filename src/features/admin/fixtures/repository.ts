import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database } from "@/db/client";
import { articles, competitions, fixtureEvents, fixtureSquadMembers, fixtures, players, type Fixture, type FixtureEvent, type FixtureSquadMember } from "@/db/schema";
import { playerDisplayName } from "@/features/players/repository";
import { CONTENT_STATUS_LABELS, type ContentStatus } from "../content-status";
import type { FormValues } from "../form-fields";
import { toClubDateTimeInput } from "../form-input";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import type { EventValues, FixtureStatusValue, FixtureValues, Option, SquadMemberValues } from "./schema";

export type FixtureListParams = ListParams<ContentStatus> & { match: FixtureStatusValue | null };

export type FixtureListRow = Pick<
  Fixture,
  "id" | "opponentName" | "kickoffAt" | "kickoffTimeTbc" | "venueSide" | "status" | "goalsFor" | "goalsAgainst" | "round" | "publishStatus" | "isDemo"
> & { competitionName: string | null };

function fixtureSearch({ q, status, match }: FixtureListParams): SQL | undefined {
  const pattern = containsPattern(q);
  return and(
    status ? eq(fixtures.publishStatus, status) : undefined,
    match ? eq(fixtures.status, match) : undefined,
    q ? or(ilike(fixtures.opponentName, pattern), ilike(fixtures.opponentShortName, pattern), ilike(fixtures.round, pattern), ilike(fixtures.slug, pattern)) : undefined,
  );
}

export async function listAdminFixtures(db: Database, params: FixtureListParams): Promise<Page<FixtureListRow>> {
  const where = fixtureSearch(params);
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: fixtures.id,
        opponentName: fixtures.opponentName,
        kickoffAt: fixtures.kickoffAt,
        kickoffTimeTbc: fixtures.kickoffTimeTbc,
        venueSide: fixtures.venueSide,
        status: fixtures.status,
        goalsFor: fixtures.goalsFor,
        goalsAgainst: fixtures.goalsAgainst,
        round: fixtures.round,
        publishStatus: fixtures.publishStatus,
        isDemo: fixtures.isDemo,
        competitionName: competitions.name,
      })
      .from(fixtures)
      .leftJoin(competitions, eq(competitions.id, fixtures.competitionId))
      .where(where)
      .orderBy(desc(fixtures.kickoffAt), asc(fixtures.id))
      .limit(PAGE_SIZE)
      .offset(offsetFor(params.page)),
    db.select({ total: count() }).from(fixtures).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

export async function getFixture(db: Database, id: string): Promise<Fixture | null> {
  const [row] = await db.select().from(fixtures).where(eq(fixtures.id, id));
  return row ?? null;
}

export function fixtureFormValues(fixture: Fixture): FormValues {
  return {
    opponentName: fixture.opponentName,
    opponentShortName: fixture.opponentShortName,
    opponentCrestId: fixture.opponentCrestId,
    competitionId: fixture.competitionId,
    round: fixture.round,
    kickoffAt: toClubDateTimeInput(fixture.kickoffAt),
    kickoffTimeTbc: fixture.kickoffTimeTbc,
    venueSide: fixture.venueSide,
    venueName: fixture.venueName,
    status: fixture.status,
    statusNote: fixture.statusNote,
    goalsFor: fixture.goalsFor,
    goalsAgainst: fixture.goalsAgainst,
    ticketInfo: fixture.ticketInfo,
    reportArticleId: fixture.reportArticleId,
    slug: fixture.slug,
  };
}

export async function insertFixture(db: Database, values: FixtureValues): Promise<Fixture> {
  const [row] = await db
    .insert(fixtures)
    .values({ ...values, publishStatus: "draft" })
    .returning();
  return row!;
}

export async function updateFixture(db: Database, id: string, values: FixtureValues): Promise<Fixture | null> {
  const [row] = await db.update(fixtures).set(values).where(eq(fixtures.id, id)).returning();
  return row ?? null;
}

export async function setFixturePublishStatus(db: Database, id: string, status: ContentStatus): Promise<void> {
  await db.update(fixtures).set({ publishStatus: status }).where(eq(fixtures.id, id));
}

export async function deleteFixture(db: Database, id: string): Promise<Fixture | null> {
  const [row] = await db.delete(fixtures).where(eq(fixtures.id, id)).returning();
  return row ?? null;
}

/** Articles a fixture can link as its match report, most recently edited first. */
export async function listReportOptions(db: Database): Promise<Option[]> {
  const rows = await db
    .select({ id: articles.id, title: articles.title, status: articles.status })
    .from(articles)
    .orderBy(desc(articles.updatedAt))
    .limit(200);
  return rows.map((row) => ({ value: row.id, label: row.status === "published" ? row.title : `${row.title} (${CONTENT_STATUS_LABELS[row.status].toLowerCase()})` }));
}

/* ---------- Players for squads and events ---------- */

/**
 * Players who can be put in this match. A real match lists real players
 * only and a demonstration match demonstration players only, the same rule
 * the public match page applies when it names people.
 */
export async function listMatchPlayerOptions(db: Database, fixture: Pick<Fixture, "isDemo">): Promise<Option[]> {
  const rows = await db
    .select({
      id: players.id,
      firstName: players.firstName,
      lastName: players.lastName,
      knownAs: players.knownAs,
      shirtNumber: players.shirtNumber,
      status: players.status,
    })
    .from(players)
    .where(eq(players.isDemo, fixture.isDemo))
    .orderBy(asc(players.lastName), asc(players.firstName))
    .limit(300);
  return rows.map((row) => {
    const number = row.shirtNumber ? ` #${row.shirtNumber}` : "";
    const hidden = row.status === "published" ? "" : ` (${CONTENT_STATUS_LABELS[row.status].toLowerCase()}, not shown publicly)`;
    return { value: row.id, label: `${playerDisplayName(row)}${number}${hidden}` };
  });
}

/** Whether every id is a player this match may name (see listMatchPlayerOptions). */
export async function playersFitMatch(db: Database, fixture: Pick<Fixture, "isDemo">, ids: readonly (string | null)[]): Promise<boolean> {
  const wanted = [...new Set(ids.filter((value): value is string => Boolean(value)))];
  if (wanted.length === 0) return true;
  const [row] = await db
    .select({ total: count() })
    .from(players)
    .where(and(eq(players.isDemo, fixture.isDemo), inArray(players.id, wanted)));
  return (row?.total ?? 0) === wanted.length;
}

/* ---------- Matchday squad ---------- */

export interface SquadRow extends FixtureSquadMember {
  name: string;
  usualShirtNumber: number | null;
  playerStatus: ContentStatus;
}

export async function listSquad(db: Database, fixtureId: string): Promise<SquadRow[]> {
  const rows = await db
    .select({
      member: fixtureSquadMembers,
      firstName: players.firstName,
      lastName: players.lastName,
      knownAs: players.knownAs,
      usualShirtNumber: players.shirtNumber,
      playerStatus: players.status,
    })
    .from(fixtureSquadMembers)
    .innerJoin(players, eq(players.id, fixtureSquadMembers.playerId))
    .where(eq(fixtureSquadMembers.fixtureId, fixtureId))
    .orderBy(asc(fixtureSquadMembers.role), asc(fixtureSquadMembers.sortOrder), asc(players.lastName));
  return rows.map(({ member, usualShirtNumber, playerStatus, ...name }) => ({ ...member, name: playerDisplayName(name), usualShirtNumber, playerStatus }));
}

export async function insertSquadMember(db: Database, fixtureId: string, values: SquadMemberValues): Promise<FixtureSquadMember> {
  const [row] = await db
    .insert(fixtureSquadMembers)
    .values({ ...values, fixtureId })
    .returning();
  return row!;
}

export async function getSquadMember(db: Database, id: string): Promise<FixtureSquadMember | null> {
  const [row] = await db.select().from(fixtureSquadMembers).where(eq(fixtureSquadMembers.id, id));
  return row ?? null;
}

/** Makes one member captain and clears the armband from everyone else in that squad. */
export async function setSquadCaptain(db: Database, member: Pick<FixtureSquadMember, "id" | "fixtureId">): Promise<void> {
  await db.update(fixtureSquadMembers).set({ isCaptain: false }).where(eq(fixtureSquadMembers.fixtureId, member.fixtureId));
  await db.update(fixtureSquadMembers).set({ isCaptain: true }).where(eq(fixtureSquadMembers.id, member.id));
}

export async function deleteSquadMember(db: Database, id: string): Promise<FixtureSquadMember | null> {
  const [row] = await db.delete(fixtureSquadMembers).where(eq(fixtureSquadMembers.id, id)).returning();
  return row ?? null;
}

/* ---------- Match events ---------- */

export interface EventRow extends FixtureEvent {
  playerName: string | null;
  relatedPlayerName: string | null;
}

const relatedPlayers = alias(players, "related_players");

export async function listEvents(db: Database, fixtureId: string): Promise<EventRow[]> {
  const rows = await db
    .select({
      event: fixtureEvents,
      player: { firstName: players.firstName, lastName: players.lastName, knownAs: players.knownAs },
      related: { firstName: relatedPlayers.firstName, lastName: relatedPlayers.lastName, knownAs: relatedPlayers.knownAs },
    })
    .from(fixtureEvents)
    .leftJoin(players, eq(players.id, fixtureEvents.playerId))
    .leftJoin(relatedPlayers, eq(relatedPlayers.id, fixtureEvents.relatedPlayerId))
    .where(eq(fixtureEvents.fixtureId, fixtureId))
    .orderBy(sql`${fixtureEvents.minute} ASC NULLS LAST`, sql`${fixtureEvents.addedTime} ASC NULLS FIRST`, asc(fixtureEvents.sortOrder), asc(fixtureEvents.createdAt));
  return rows.map(({ event, player, related }) => ({
    ...event,
    playerName: player ? playerDisplayName(player) : null,
    relatedPlayerName: related ? playerDisplayName(related) : null,
  }));
}

export async function insertEvent(db: Database, fixtureId: string, values: EventValues): Promise<FixtureEvent> {
  const [row] = await db
    .insert(fixtureEvents)
    .values({ ...values, fixtureId })
    .returning();
  return row!;
}

export async function deleteEvent(db: Database, id: string): Promise<FixtureEvent | null> {
  const [row] = await db.delete(fixtureEvents).where(eq(fixtureEvents.id, id)).returning();
  return row ?? null;
}
