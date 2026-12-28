import { and, asc, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { competitions, competitionStandings, fixtures, type Competition, type CompetitionStanding } from "@/db/schema";
import type { ContentStatus } from "../content-status";
import type { FormValues } from "../form-fields";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import type { CompetitionValues, StandingValues } from "./schema";

export type CompetitionListRow = Pick<Competition, "id" | "name" | "season" | "kind" | "standingsStatus" | "standingsAsOf" | "isDemo" | "updatedAt"> & {
  fixtureCount: number;
};

function competitionSearch({ q, status }: ListParams<ContentStatus>): SQL | undefined {
  const pattern = containsPattern(q);
  return and(
    status ? eq(competitions.standingsStatus, status) : undefined,
    q ? or(ilike(competitions.name, pattern), ilike(competitions.shortName, pattern), ilike(competitions.season, pattern)) : undefined,
  );
}

export async function listAdminCompetitions(db: Database, params: ListParams<ContentStatus>): Promise<Page<CompetitionListRow>> {
  const where = competitionSearch(params);
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: competitions.id,
        name: competitions.name,
        season: competitions.season,
        kind: competitions.kind,
        standingsStatus: competitions.standingsStatus,
        standingsAsOf: competitions.standingsAsOf,
        isDemo: competitions.isDemo,
        updatedAt: competitions.updatedAt,
        fixtureCount: count(fixtures.id),
      })
      .from(competitions)
      .leftJoin(fixtures, eq(fixtures.competitionId, competitions.id))
      .where(where)
      .groupBy(competitions.id)
      .orderBy(desc(competitions.season), asc(competitions.name), asc(competitions.id))
      .limit(PAGE_SIZE)
      .offset(offsetFor(params.page)),
    db.select({ total: count() }).from(competitions).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

/** Competitions for the fixture form's list, newest season first. */
export async function listCompetitionOptions(db: Database): Promise<{ value: string; label: string }[]> {
  const rows = await db
    .select({ id: competitions.id, name: competitions.name, season: competitions.season })
    .from(competitions)
    .orderBy(desc(competitions.season), asc(competitions.name))
    .limit(200);
  return rows.map((row) => ({ value: row.id, label: row.season ? `${row.name} (${row.season})` : row.name }));
}

export async function getCompetition(db: Database, id: string): Promise<Competition | null> {
  const [row] = await db.select().from(competitions).where(eq(competitions.id, id));
  return row ?? null;
}

export function competitionFormValues(competition: Competition): FormValues {
  return {
    name: competition.name,
    shortName: competition.shortName,
    slug: competition.slug,
    kind: competition.kind,
    season: competition.season,
    standingsAsOf: competition.standingsAsOf ? competition.standingsAsOf.toISOString().slice(0, 10) : "",
    standingsSource: competition.standingsSource,
  };
}

export async function insertCompetition(db: Database, values: CompetitionValues): Promise<Competition> {
  const [row] = await db
    .insert(competitions)
    .values({ ...values, standingsStatus: "draft" })
    .returning();
  return row!;
}

export async function updateCompetition(db: Database, id: string, values: CompetitionValues): Promise<Competition | null> {
  const [row] = await db.update(competitions).set(values).where(eq(competitions.id, id)).returning();
  return row ?? null;
}

export async function setStandingsStatus(db: Database, id: string, status: ContentStatus): Promise<void> {
  await db.update(competitions).set({ standingsStatus: status }).where(eq(competitions.id, id));
}

/** How many fixtures name this competition; deleting it leaves them without one. */
export async function competitionFixtureCount(db: Database, id: string): Promise<number> {
  const [row] = await db.select({ total: count() }).from(fixtures).where(eq(fixtures.competitionId, id));
  return row?.total ?? 0;
}

export async function deleteCompetition(db: Database, id: string): Promise<Competition | null> {
  const [row] = await db.delete(competitions).where(eq(competitions.id, id)).returning();
  return row ?? null;
}

/* ---------- Table rows ---------- */

export async function listStandings(db: Database, competitionId: string): Promise<CompetitionStanding[]> {
  return db
    .select()
    .from(competitionStandings)
    .where(eq(competitionStandings.competitionId, competitionId))
    .orderBy(asc(competitionStandings.position), asc(competitionStandings.teamName));
}

export async function getStanding(db: Database, id: string): Promise<CompetitionStanding | null> {
  const [row] = await db.select().from(competitionStandings).where(eq(competitionStandings.id, id));
  return row ?? null;
}

export function standingFormValues(row: CompetitionStanding): FormValues {
  return {
    position: row.position,
    teamName: row.teamName,
    isGoldenQueens: row.isGoldenQueens,
    played: row.played,
    won: row.won,
    drawn: row.drawn,
    lost: row.lost,
    goalsFor: row.goalsFor,
    goalsAgainst: row.goalsAgainst,
    points: row.points,
    note: row.note,
  };
}

export async function insertStanding(db: Database, competitionId: string, values: StandingValues): Promise<CompetitionStanding> {
  const [row] = await db
    .insert(competitionStandings)
    .values({ ...values, competitionId })
    .returning();
  return row!;
}

/** Updates a row only within its own competition, so a forged id cannot reach another table. */
export async function updateStanding(db: Database, id: string, competitionId: string, values: StandingValues): Promise<CompetitionStanding | null> {
  const [row] = await db
    .update(competitionStandings)
    .set(values)
    .where(and(eq(competitionStandings.id, id), eq(competitionStandings.competitionId, competitionId)))
    .returning();
  return row ?? null;
}

export async function deleteStanding(db: Database, id: string): Promise<CompetitionStanding | null> {
  const [row] = await db.delete(competitionStandings).where(eq(competitionStandings.id, id)).returning();
  return row ?? null;
}
