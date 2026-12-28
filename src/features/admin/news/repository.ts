import { and, asc, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { articles, newsCategories, users, type Article, type NewsCategory } from "@/db/schema";
import type { ContentStatus } from "../content-status";
import type { FormValues } from "../form-fields";
import { toClubDateTimeInput } from "../form-input";
import { containsPattern, offsetFor, pageCount, PAGE_SIZE, type ListParams, type Page } from "../list-params";
import type { ArticleValues, CategoryValues } from "./schema";

/* Reads and writes behind the admin news pages. Validation happens before these are called. */

export interface ArticleListRow {
  id: string;
  title: string;
  slug: string;
  status: ContentStatus;
  publishedAt: Date | null;
  updatedAt: Date;
  isFeatured: boolean;
  isDemo: boolean;
  categoryName: string | null;
  authorName: string | null;
}

function articleSearch({ q, status }: ListParams<ContentStatus>): SQL | undefined {
  return and(
    status ? eq(articles.status, status) : undefined,
    q ? or(ilike(articles.title, containsPattern(q)), ilike(articles.slug, containsPattern(q))) : undefined,
  );
}

export async function listAdminArticles(db: Database, params: ListParams<ContentStatus>): Promise<Page<ArticleListRow>> {
  const where = articleSearch(params);
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: articles.id,
        title: articles.title,
        slug: articles.slug,
        status: articles.status,
        publishedAt: articles.publishedAt,
        updatedAt: articles.updatedAt,
        isFeatured: articles.isFeatured,
        isDemo: articles.isDemo,
        categoryName: newsCategories.name,
        authorName: users.name,
      })
      .from(articles)
      .leftJoin(newsCategories, eq(newsCategories.id, articles.categoryId))
      .leftJoin(users, eq(users.id, articles.authorId))
      .where(where)
      .orderBy(desc(articles.updatedAt), asc(articles.id))
      .limit(PAGE_SIZE)
      .offset(offsetFor(params.page)),
    db.select({ total: count() }).from(articles).where(where),
  ]);
  const total = totals?.total ?? 0;
  return { rows, total, page: params.page, pageCount: pageCount(total) };
}

export async function getArticle(db: Database, id: string): Promise<Article | null> {
  const [row] = await db.select().from(articles).where(eq(articles.id, id));
  return row ?? null;
}

export function articleFormValues(article: Article): FormValues {
  return {
    title: article.title,
    slug: article.slug,
    categoryId: article.categoryId,
    excerpt: article.excerpt,
    body: article.body,
    coverId: article.coverId,
    bylineName: article.bylineName,
    readingMinutes: article.readingMinutes,
    publishedAt: toClubDateTimeInput(article.publishedAt),
    isFeatured: article.isFeatured,
    seoTitle: article.seoTitle,
    seoDescription: article.seoDescription,
  };
}

export async function insertArticle(db: Database, values: ArticleValues & { authorId: string }): Promise<Article> {
  const [row] = await db.insert(articles).values({ ...values, status: "draft" }).returning();
  return row!;
}

export async function updateArticle(db: Database, id: string, values: ArticleValues): Promise<Article | null> {
  const [row] = await db.update(articles).set(values).where(eq(articles.id, id)).returning();
  return row ?? null;
}

export async function setArticleStatus(
  db: Database,
  id: string,
  update: { status: ContentStatus; publishedAt: Date | null },
): Promise<void> {
  await db.update(articles).set(update).where(eq(articles.id, id));
}

export async function deleteArticle(db: Database, id: string): Promise<Article | null> {
  const [row] = await db.delete(articles).where(eq(articles.id, id)).returning();
  return row ?? null;
}

/* ---------- Categories ---------- */

export interface CategoryRow extends NewsCategory {
  articleCount: number;
}

export async function listCategories(db: Database): Promise<CategoryRow[]> {
  const rows = await db
    .select({ category: newsCategories, articleCount: count(articles.id) })
    .from(newsCategories)
    .leftJoin(articles, eq(articles.categoryId, newsCategories.id))
    .groupBy(newsCategories.id)
    .orderBy(asc(newsCategories.sortOrder), asc(newsCategories.name));
  return rows.map(({ category, articleCount }) => ({ ...category, articleCount }));
}

export async function listCategoryOptions(db: Database): Promise<{ value: string; label: string }[]> {
  const rows = await db
    .select({ value: newsCategories.id, label: newsCategories.name })
    .from(newsCategories)
    .orderBy(asc(newsCategories.sortOrder), asc(newsCategories.name));
  return rows;
}

export async function getCategory(db: Database, id: string): Promise<NewsCategory | null> {
  const [row] = await db.select().from(newsCategories).where(eq(newsCategories.id, id));
  return row ?? null;
}

export function categoryFormValues(category: NewsCategory): FormValues {
  return { name: category.name, slug: category.slug, description: category.description, sortOrder: category.sortOrder };
}

export async function insertCategory(db: Database, values: CategoryValues): Promise<NewsCategory> {
  const [row] = await db.insert(newsCategories).values(values).returning();
  return row!;
}

export async function updateCategory(db: Database, id: string, values: CategoryValues): Promise<NewsCategory | null> {
  const [row] = await db.update(newsCategories).set(values).where(eq(newsCategories.id, id)).returning();
  return row ?? null;
}

/** Articles in a deleted category stay, uncategorised (the foreign key sets null). */
export async function deleteCategory(db: Database, id: string): Promise<NewsCategory | null> {
  const [row] = await db.delete(newsCategories).where(eq(newsCategories.id, id)).returning();
  return row ?? null;
}
