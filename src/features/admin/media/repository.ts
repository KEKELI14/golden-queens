import { and, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { articles, fixtures, galleries, galleryItems, mediaAssets, players, staff, users, type MediaAsset } from "@/db/schema";
import type { FormValues } from "../form-fields";
import { containsPattern, offsetFor, pageCount, type ListParams, type Page } from "../list-params";
import type { MediaDetails, MediaKindFilter, VideoValues } from "./schema";

/** A grid fits more tiles per page than a table fits rows. */
export const MEDIA_PAGE_SIZE = 36;

export const CONSENT_FILTERS = [
  { value: "pending", label: "Consent needed" },
  { value: "confirmed", label: "Consent confirmed" },
] as const;
export type ConsentFilter = (typeof CONSENT_FILTERS)[number]["value"];

export type MediaListParams = ListParams<MediaKindFilter> & {
  consent: ConsentFilter | null;
};

export interface MediaTile {
  id: string;
  kind: "image" | "video";
  url: string | null;
  width: number | null;
  height: number | null;
  blurDataUrl: string | null;
  videoProvider: string | null;
  videoId: string | null;
  altText: string;
  caption: string | null;
  usageConsentConfirmed: boolean;
  createdAt: Date;
  uploaderName: string | null;
}

function mediaSearch({ q, status, consent }: MediaListParams): SQL | undefined {
  return and(
    status ? eq(mediaAssets.kind, status) : undefined,
    consent ? eq(mediaAssets.usageConsentConfirmed, consent === "confirmed") : undefined,
    q
      ? or(ilike(mediaAssets.altText, containsPattern(q)), ilike(mediaAssets.caption, containsPattern(q)), ilike(mediaAssets.credit, containsPattern(q)))
      : undefined,
  );
}

export async function listMedia(db: Database, params: MediaListParams): Promise<Page<MediaTile>> {
  const where = mediaSearch(params);
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: mediaAssets.id,
        kind: mediaAssets.kind,
        url: mediaAssets.url,
        width: mediaAssets.width,
        height: mediaAssets.height,
        blurDataUrl: mediaAssets.blurDataUrl,
        videoProvider: mediaAssets.videoProvider,
        videoId: mediaAssets.videoId,
        altText: mediaAssets.altText,
        caption: mediaAssets.caption,
        usageConsentConfirmed: mediaAssets.usageConsentConfirmed,
        createdAt: mediaAssets.createdAt,
        uploaderName: users.name,
      })
      .from(mediaAssets)
      .leftJoin(users, eq(users.id, mediaAssets.uploadedBy))
      .where(where)
      .orderBy(desc(mediaAssets.createdAt), desc(mediaAssets.id))
      .limit(MEDIA_PAGE_SIZE)
      .offset(offsetFor(params.page, MEDIA_PAGE_SIZE)),
    db.select({ total: count() }).from(mediaAssets).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total, MEDIA_PAGE_SIZE) };
}

export async function getMedia(db: Database, id: string): Promise<(MediaAsset & { uploaderName: string | null }) | null> {
  const [row] = await db
    .select({ asset: mediaAssets, uploaderName: users.name })
    .from(mediaAssets)
    .leftJoin(users, eq(users.id, mediaAssets.uploadedBy))
    .where(eq(mediaAssets.id, id));
  return row ? { ...row.asset, uploaderName: row.uploaderName } : null;
}

export interface MediaUsage {
  articles: number;
  players: number;
  staff: number;
  galleries: number;
  galleryItems: number;
  fixtures: number;
}

/** Where an item is used, so nobody deletes a photo without knowing what it leaves blank. */
export async function mediaUsage(db: Database, id: string): Promise<MediaUsage> {
  const tally = async (query: Promise<{ total: number }[]>) => (await query)[0]?.total ?? 0;
  const [articleCount, playerCount, staffCount, galleryCount, itemCount, fixtureCount] = await Promise.all([
    tally(db.select({ total: count() }).from(articles).where(eq(articles.coverId, id))),
    tally(db.select({ total: count() }).from(players).where(eq(players.photoId, id))),
    tally(db.select({ total: count() }).from(staff).where(eq(staff.photoId, id))),
    tally(db.select({ total: count() }).from(galleries).where(eq(galleries.coverId, id))),
    tally(db.select({ total: count() }).from(galleryItems).where(eq(galleryItems.mediaId, id))),
    tally(db.select({ total: count() }).from(fixtures).where(eq(fixtures.opponentCrestId, id))),
  ]);
  return { articles: articleCount, players: playerCount, staff: staffCount, galleries: galleryCount, galleryItems: itemCount, fixtures: fixtureCount };
}

export function usageTotal(usage: MediaUsage): number {
  return Object.values(usage).reduce((sum, value) => sum + value, 0);
}

export function mediaFormValues(asset: MediaAsset): FormValues {
  return {
    altText: asset.altText,
    caption: asset.caption,
    credit: asset.credit,
    usageConsentConfirmed: asset.usageConsentConfirmed,
    usageConsentNote: asset.usageConsentNote,
  };
}

export async function updateMediaDetails(db: Database, id: string, values: MediaDetails): Promise<MediaAsset | null> {
  const [row] = await db.update(mediaAssets).set(values).where(eq(mediaAssets.id, id)).returning();
  return row ?? null;
}

export async function insertVideo(db: Database, values: VideoValues & { uploadedBy: string }): Promise<MediaAsset> {
  const [row] = await db
    .insert(mediaAssets)
    .values({ ...values, kind: "video" })
    .returning();
  return row!;
}

export async function deleteMedia(db: Database, id: string): Promise<MediaAsset | null> {
  const [row] = await db.delete(mediaAssets).where(eq(mediaAssets.id, id)).returning();
  return row ?? null;
}
