import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mediaAssets } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { CONTENT_STATUSES } from "../content-status";
import { parseListParams } from "../list-params";
import {
  getGalleryItem,
  insertGallery,
  insertGalleryItem,
  listAdminGalleries,
  listGalleryItems,
  listGalleryMediaOptions,
  moveGalleryItem,
  publishableCount,
  setGalleryStatus,
} from "./repository";

let testDb: TestDatabase;
let galleryId: string;
const photos: string[] = [];
let unconsentedId: string;
let videoId: string;

const photo = (name: string, altText: string, consented = true) => ({
  kind: "image" as const,
  url: `/media-files/2027/${name}aaaaaaaaaaaaaaaa.webp`,
  altText,
  usageConsentConfirmed: consented,
});

beforeAll(async () => {
  testDb = await createTestDb();
  const rows = await testDb.db
    .insert(mediaAssets)
    .values([
      photo("kickoff", "Kick-off"),
      photo("goal", "Goal celebration"),
      photo("huddle", "Team huddle"),
      photo("crowd", "Crowd", false),
      { kind: "video", videoProvider: "youtube", videoId: "dQw4w9WgXcQ", altText: "Highlights", usageConsentConfirmed: true },
    ])
    .returning();
  photos.push(rows[0]!.id, rows[1]!.id, rows[2]!.id);
  unconsentedId = rows[3]!.id;
  videoId = rows[4]!.id;
  const gallery = await insertGallery(testDb.db, { title: "Opening day", slug: "opening-day", description: null, category: "matches", eventDate: "2027-01-23", coverId: null });
  galleryId = gallery.id;
});

afterAll(async () => {
  await testDb.close();
});

describe("gallery items", () => {
  it("adds items to the end in the order they are added", async () => {
    for (const mediaId of photos) await insertGalleryItem(testDb.db, galleryId, { mediaId, caption: null });
    const items = await listGalleryItems(testDb.db, galleryId);
    expect(items.map((item) => item.mediaId)).toEqual(photos);
    expect(items.map((item) => item.sortOrder)).toEqual([0, 1, 2]);
  });

  it("offers only consented media not already in the gallery, videos included", async () => {
    const options = await listGalleryMediaOptions(testDb.db, galleryId);
    expect(options.map((option) => option.value)).toEqual([videoId]);
    expect(options[0]?.label).toMatch(/^Video: Highlights/);
    expect(options.some((option) => option.value === unconsentedId)).toBe(false);
  });

  it("moves an item up and down, and not past either end", async () => {
    const [first, second, third] = await listGalleryItems(testDb.db, galleryId);
    expect(await moveGalleryItem(testDb.db, (await getGalleryItem(testDb.db, third!.id))!, "up")).toBe(true);
    expect((await listGalleryItems(testDb.db, galleryId)).map((item) => item.id)).toEqual([first!.id, third!.id, second!.id]);
    expect(await moveGalleryItem(testDb.db, (await getGalleryItem(testDb.db, first!.id))!, "up")).toBe(false);
    expect(await moveGalleryItem(testDb.db, (await getGalleryItem(testDb.db, second!.id))!, "down")).toBe(false);
  });

  it("counts only consented items as visible", async () => {
    await insertGalleryItem(testDb.db, galleryId, { mediaId: unconsentedId, caption: "Added before consent was withdrawn" });
    const items = await listGalleryItems(testDb.db, galleryId);
    expect(items).toHaveLength(4);
    expect(publishableCount(items)).toBe(3);
  });

  it("refuses a second copy of the same media in one gallery", async () => {
    await expect(insertGalleryItem(testDb.db, galleryId, { mediaId: photos[0]!, caption: null })).rejects.toThrow();
  });
});

describe("listAdminGalleries", () => {
  it("counts items and filters by status", async () => {
    const drafts = await listAdminGalleries(testDb.db, parseListParams({ status: "draft" }, CONTENT_STATUSES));
    expect(drafts.rows).toEqual([expect.objectContaining({ title: "Opening day", itemCount: 4 })]);
    await setGalleryStatus(testDb.db, galleryId, { status: "published", publishedAt: new Date("2027-01-24T09:00:00Z") });
    expect((await listAdminGalleries(testDb.db, parseListParams({ status: "draft" }, CONTENT_STATUSES))).total).toBe(0);
  });
});
