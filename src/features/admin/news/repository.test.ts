import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { articles, newsCategories, users } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { parseListParams } from "../list-params";
import {
  deleteCategory,
  getArticle,
  insertArticle,
  listAdminArticles,
  listCategories,
  setArticleStatus,
  updateArticle,
} from "./repository";

let testDb: TestDatabase;
let authorId: string;
let categoryId: string;
const NOW = new Date("2027-02-01T12:00:00Z");

const list = (query: Record<string, string>) =>
  listAdminArticles(testDb.db, parseListParams(query, ["draft", "published", "archived"] as const));

beforeAll(async () => {
  testDb = await createTestDb();
  const { db } = testDb;
  const [author] = await db.insert(users).values({ email: "writer@example.org", name: "Club Writer", passwordHash: "x" }).returning();
  authorId = author!.id;
  const [category] = await db.insert(newsCategories).values({ slug: "club-news", name: "Club News" }).returning();
  categoryId = category!.id;

  await db.insert(articles).values([
    { slug: "season-opener", title: "Season opener report", status: "published", publishedAt: NOW, categoryId, authorId },
    { slug: "kit-launch", title: "New kit unveiled", status: "draft", categoryId },
    { slug: "old-news", title: "An archived note", status: "archived", publishedAt: NOW },
    { slug: "fifty-percent", title: "Attendance up 50% at training", status: "draft" },
  ]);
});

afterAll(async () => {
  await testDb.close();
});

describe("listAdminArticles", () => {
  it("lists every status, with category and author names", async () => {
    const page = await list({});
    expect(page.total).toBe(4);
    const opener = page.rows.find((row) => row.slug === "season-opener");
    expect(opener).toMatchObject({ categoryName: "Club News", authorName: "Club Writer", status: "published" });
  });

  it("filters by status", async () => {
    const page = await list({ status: "draft" });
    expect(page.rows.map((row) => row.slug).sort()).toEqual(["fifty-percent", "kit-launch"]);
  });

  it("searches headlines and slugs without case", async () => {
    expect((await list({ q: "KIT" })).rows.map((row) => row.slug)).toEqual(["kit-launch"]);
    expect((await list({ q: "opener" })).rows.map((row) => row.slug)).toEqual(["season-opener"]);
  });

  it("treats % in a search as text, not a wildcard", async () => {
    expect((await list({ q: "50%" })).rows.map((row) => row.slug)).toEqual(["fifty-percent"]);
    expect((await list({ q: "%" })).rows.map((row) => row.slug)).toEqual(["fifty-percent"]);
  });

  it("ignores an unknown status rather than failing", async () => {
    expect((await list({ status: "deleted" })).total).toBe(4);
  });
});

describe("article writes", () => {
  it("creates new articles as drafts, whatever else is posted", async () => {
    const created = await insertArticle(testDb.db, {
      title: "Draft from the admin",
      slug: "draft-from-the-admin",
      categoryId: null,
      excerpt: "",
      body: "Text.",
      coverId: null,
      bylineName: null,
      readingMinutes: null,
      publishedAt: null,
      isFeatured: false,
      seoTitle: null,
      seoDescription: null,
      authorId,
    });
    expect(created.status).toBe("draft");
    expect(created.authorId).toBe(authorId);
  });

  it("updates and changes status", async () => {
    const [draft] = (await list({ q: "kit-launch" })).rows;
    const updated = await updateArticle(testDb.db, draft!.id, {
      title: "New kit unveiled for 2027",
      slug: "kit-launch",
      categoryId,
      excerpt: "The new kit.",
      body: "Body.",
      coverId: null,
      bylineName: "Media Team",
      readingMinutes: 2,
      publishedAt: null,
      isFeatured: true,
      seoTitle: null,
      seoDescription: null,
    });
    expect(updated?.title).toBe("New kit unveiled for 2027");

    await setArticleStatus(testDb.db, draft!.id, { status: "published", publishedAt: NOW });
    expect((await getArticle(testDb.db, draft!.id))?.status).toBe("published");
  });

  it("refuses to publish without a publication date (database rule)", async () => {
    const [draft] = (await list({ q: "fifty-percent" })).rows;
    await expect(setArticleStatus(testDb.db, draft!.id, { status: "published", publishedAt: null })).rejects.toThrow();
  });
});

describe("categories", () => {
  it("counts articles per category, and deleting one keeps its articles", async () => {
    const [clubNews] = await listCategories(testDb.db);
    expect(clubNews).toMatchObject({ name: "Club News", articleCount: 2 });

    await deleteCategory(testDb.db, categoryId);
    const opener = (await list({ q: "season-opener" })).rows[0];
    expect(opener).toMatchObject({ slug: "season-opener", categoryName: null });
  });
});
