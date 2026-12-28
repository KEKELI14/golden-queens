import { and, asc, count, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { fixtureEvents, fixtureSquadMembers, players, type Player } from "@/db/schema";
import type { ContentStatus } from "../content-status";
import type { FormValues } from "../form-fields";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import type { PlayerValues, SquadValue } from "./schema";

export type PlayerListParams = ListParams<ContentStatus> & { squad: SquadValue | null };

export type PlayerListRow = Pick<
  Player,
  "id" | "slug" | "firstName" | "lastName" | "knownAs" | "shirtNumber" | "position" | "squad" | "status" | "publicationConsent" | "consentGivenBy" | "isDemo" | "updatedAt"
>;

function playerSearch({ q, status, squad }: PlayerListParams): SQL | undefined {
  const pattern = containsPattern(q);
  return and(
    status ? eq(players.status, status) : undefined,
    squad ? eq(players.squad, squad) : undefined,
    q
      ? or(
          ilike(sql`${players.firstName} || ' ' || ${players.lastName}`, pattern),
          ilike(players.knownAs, pattern),
          ilike(players.slug, pattern),
        )
      : undefined,
  );
}

export async function listAdminPlayers(db: Database, params: PlayerListParams): Promise<Page<PlayerListRow>> {
  const where = playerSearch(params);
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: players.id,
        slug: players.slug,
        firstName: players.firstName,
        lastName: players.lastName,
        knownAs: players.knownAs,
        shirtNumber: players.shirtNumber,
        position: players.position,
        squad: players.squad,
        status: players.status,
        publicationConsent: players.publicationConsent,
        consentGivenBy: players.consentGivenBy,
        isDemo: players.isDemo,
        updatedAt: players.updatedAt,
      })
      .from(players)
      .where(where)
      // Enum order: first team before development before academy; goalkeepers to forwards.
      .orderBy(asc(players.squad), asc(players.position), asc(players.sortOrder), asc(players.lastName), asc(players.id))
      .limit(PAGE_SIZE)
      .offset(offsetFor(params.page)),
    db.select({ total: count() }).from(players).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

export async function getPlayer(db: Database, id: string): Promise<Player | null> {
  const [row] = await db.select().from(players).where(eq(players.id, id));
  return row ?? null;
}

export function playerFormValues(player: Player): FormValues {
  return {
    firstName: player.firstName,
    lastName: player.lastName,
    knownAs: player.knownAs,
    slug: player.slug,
    shirtNumber: player.shirtNumber,
    position: player.position,
    positionDetail: player.positionDetail,
    squad: player.squad,
    preferredFoot: player.preferredFoot,
    nationality: player.nationality,
    joinedOn: player.joinedOn,
    bio: player.bio,
    footballBackground: player.footballBackground,
    developmentFocus: player.developmentFocus,
    photoId: player.photoId,
    sortOrder: player.sortOrder,
    publicationConsent: player.publicationConsent,
    consentGivenBy: player.consentGivenBy,
    consentNote: player.consentNote,
  };
}

type PlayerWrite = PlayerValues & { consentRecordedAt: Date | null };

export async function insertPlayer(db: Database, values: PlayerWrite): Promise<Player> {
  const [row] = await db
    .insert(players)
    .values({ ...values, status: "draft" })
    .returning();
  return row!;
}

export async function updatePlayer(db: Database, id: string, values: PlayerWrite & { status?: ContentStatus }): Promise<Player | null> {
  const [row] = await db.update(players).set(values).where(eq(players.id, id)).returning();
  return row ?? null;
}

export async function setPlayerStatus(db: Database, id: string, update: { status: ContentStatus; publishedAt: Date | null }): Promise<void> {
  await db.update(players).set(update).where(eq(players.id, id));
}

/** Matches a deleted player appears in: her events stay (unnamed) and her matchday squad places go. */
export async function playerMatchRecords(db: Database, id: string): Promise<{ squads: number; events: number }> {
  const [[squads], [events]] = await Promise.all([
    db.select({ total: count() }).from(fixtureSquadMembers).where(eq(fixtureSquadMembers.playerId, id)),
    db
      .select({ total: count() })
      .from(fixtureEvents)
      .where(or(eq(fixtureEvents.playerId, id), eq(fixtureEvents.relatedPlayerId, id))),
  ]);
  return { squads: squads?.total ?? 0, events: events?.total ?? 0 };
}

export async function deletePlayer(db: Database, id: string): Promise<Player | null> {
  const [row] = await db.delete(players).where(eq(players.id, id)).returning();
  return row ?? null;
}
