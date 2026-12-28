import { and, asc, count, desc, eq, ilike, max, notInArray, or, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { galleries, galleryItems, mediaAssets, type Gallery, type GalleryItem } from "@/db/schema";
import { formatAdminDate } from "@/lib/format";
import type { ContentStatus, StatusUpdate } from "../content-status";
import type { FormValues } from "../form-fields";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import type { GalleryValues } from "./schema";

export type GalleryListRow = Pick<Gallery, "id" | "slug" | "title" | "category" | "eventDate" | "status" | "isDemo" | "updatedAt"> & { itemCount: number };

function gallerySearch({ q, status }: ListParams<ContentStatus>): SQL | undefined {
  const pattern = containsPattern(q);
  return and(status ? eq(galleries.status, status) : undefined, q ? or(ilike(galleries.title, pattern), ilike(galleries.slug, pattern)) : undefined);
}

export async function listAdminGalleries(db: Database, params: ListParams<ContentStatus>): Promise<Page<GalleryListRow>> {
  const where = gallerySearch(params);
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: galleries.id,
        slug: galleries.slug,
        title: galleries.title,
        category: galleries.category,
        eventDate: galleries.eventDate,
        status: galleries.status,
        isDemo: galleries.isDemo,
        updatedAt: galleries.updatedAt,
        itemCount: count(galleryItems.id),
      })
      .from(galleries)
      .leftJoin(galleryItems, eq(galleryItems.galleryId, galleries.id))
      .where(where)
      .groupBy(galleries.id)
      .orderBy(desc(galleries.updatedAt), asc(galleries.id))
      .limit(PAGE_SIZE)
      .offset(offsetFor(params.page)),
    db.select({ total: count() }).from(galleries).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

export async function getGallery(db: Database, id: string): Promise<Gallery | null> {
  const [row] = await db.select().from(galleries).where(eq(galleries.id, id));
  return row ?? null;
}

export function galleryFormValues(gallery: Gallery): FormValues {
  return {
    title: gallery.title,
    slug: gallery.slug,
    description: gallery.description,
    category: gallery.category,
    eventDate: gallery.eventDate,
    coverId: gallery.coverId,
  };
}

export async function insertGallery(db: Database, values: GalleryValues): Promise<Gallery> {
  const [row] = await db
    .insert(galleries)
    .values({ ...values, status: "draft" })
    .returning();
  return row!;
}

export async function updateGallery(db: Database, id: string, values: GalleryValues): Promise<Gallery | null> {
  const [row] = await db.update(galleries).set(values).where(eq(galleries.id, id)).returning();
  return row ?? null;
}

export async function setGalleryStatus(db: Database, id: string, update: StatusUpdate): Promise<void> {
  await db.update(galleries).set(update).where(eq(galleries.id, id));
}

export async function deleteGallery(db: Database, id: string): Promise<Gallery | null> {
  const [row] = await db.delete(galleries).where(eq(galleries.id, id)).returning();
  return row ?? null;
}

/* ---------- Items ---------- */

export interface GalleryItemRow {
  id: string;
  mediaId: string;
  caption: string | null;
  sortOrder: number;
  kind: "image" | "video";
  url: string | null;
  videoProvider: string | null;
  videoId: string | null;
  altText: string | null;
  mediaCaption: string | null;
  consented: boolean;
}

export async function listGalleryItems(db: Database, galleryId: string): Promise<GalleryItemRow[]> {
  return db
    .select({
      id: galleryItems.id,
      mediaId: galleryItems.mediaId,
      caption: galleryItems.caption,
      sortOrder: galleryItems.sortOrder,
      kind: mediaAssets.kind,
      url: mediaAssets.url,
      videoProvider: mediaAssets.videoProvider,
      videoId: mediaAssets.videoId,
      altText: mediaAssets.altText,
      mediaCaption: mediaAssets.caption,
      consented: mediaAssets.usageConsentConfirmed,
    })
    .from(galleryItems)
    .innerJoin(mediaAssets, eq(mediaAssets.id, galleryItems.mediaId))
    .where(eq(galleryItems.galleryId, galleryId))
    .orderBy(asc(galleryItems.sortOrder), asc(galleryItems.id));
}

/** Items visitors could see: those whose media has publication consent confirmed. */
export function publishableCount(items: readonly Pick<GalleryItemRow, "consented">[]): number {
  return items.filter((item) => item.consented).length;
}

/** Consented photos and videos not yet in this gallery, newest first. */
export async function listGalleryMediaOptions(db: Database, galleryId: string): Promise<{ value: string; label: string }[]> {
  const inGallery = db.select({ id: galleryItems.mediaId }).from(galleryItems).where(eq(galleryItems.galleryId, galleryId));
  const rows = await db
    .select({ id: mediaAssets.id, kind: mediaAssets.kind, altText: mediaAssets.altText, caption: mediaAssets.caption, createdAt: mediaAssets.createdAt })
    .from(mediaAssets)
    .where(and(eq(mediaAssets.usageConsentConfirmed, true), notInArray(mediaAssets.id, inGallery)))
    .orderBy(desc(mediaAssets.createdAt))
    .limit(300);
  return rows.map((row) => ({
    value: row.id,
    label: `${row.kind === "video" ? "Video" : "Photo"}: ${row.altText || row.caption || "Untitled"} · ${formatAdminDate(row.createdAt)}`,
  }));
}

export async function galleryItemCount(db: Database, galleryId: string): Promise<number> {
  const [row] = await db.select({ total: count() }).from(galleryItems).where(eq(galleryItems.galleryId, galleryId));
  return row?.total ?? 0;
}

/** Adds an item at the end of the gallery. */
export async function insertGalleryItem(db: Database, galleryId: string, values: { mediaId: string; caption: string | null }): Promise<GalleryItem> {
  const [last] = await db.select({ highest: max(galleryItems.sortOrder) }).from(galleryItems).where(eq(galleryItems.galleryId, galleryId));
  const [row] = await db
    .insert(galleryItems)
    .values({ ...values, galleryId, sortOrder: (last?.highest ?? -1) + 1 })
    .returning();
  return row!;
}

export async function getGalleryItem(db: Database, id: string): Promise<GalleryItem | null> {
  const [row] = await db.select().from(galleryItems).where(eq(galleryItems.id, id));
  return row ?? null;
}

export async function deleteGalleryItem(db: Database, id: string): Promise<GalleryItem | null> {
  const [row] = await db.delete(galleryItems).where(eq(galleryItems.id, id)).returning();
  return row ?? null;
}

/**
 * Moves an item one place up or down and renumbers the gallery 0, 1, 2…
 * so the order stays clean however it was stored. Returns false at either end.
 */
export async function moveGalleryItem(db: Database, item: Pick<GalleryItem, "id" | "galleryId">, direction: "up" | "down"): Promise<boolean> {
  const ordered = await db
    .select({ id: galleryItems.id })
    .from(galleryItems)
    .where(eq(galleryItems.galleryId, item.galleryId))
    .orderBy(asc(galleryItems.sortOrder), asc(galleryItems.id));
  const ids = ordered.map((row) => row.id);
  const from = ids.indexOf(item.id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= ids.length) return false;

  const reordered = ids.map((id, index) => (index === from ? ids[to]! : index === to ? ids[from]! : id));
  for (const [index, id] of reordered.entries()) {
    await db.update(galleryItems).set({ sortOrder: index }).where(eq(galleryItems.id, id));
  }
  return true;
}
