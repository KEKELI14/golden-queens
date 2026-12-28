"use server";

import { CACHE_TAGS } from "@/lib/cache-tags";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { statusAuditAction, statusChangeMessage, statusChangeSchema, statusUpdate } from "../content-status";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import {
  deleteArticle as deleteArticleRow,
  deleteCategory as deleteCategoryRow,
  getArticle,
  insertArticle,
  insertCategory,
  setArticleStatus,
  updateArticle,
  updateCategory,
} from "./repository";
import { articleFormSchema, categoryFormSchema, publishProblem } from "./schema";

const DRAFTS_ONLY_MESSAGE = "Your role can edit drafts only. Ask a content administrator to change a published or archived article.";

/** Creates a draft, or saves changes to an existing article. Editors may change drafts only. */
export async function saveArticle(formData: FormData): Promise<ActionResult> {
  return runAdminAction("news:write", async (context) => {
    const parsed = parseForm(articleFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, ...values } = parsed.data;

    if (!id) {
      const created = await context.db.transaction(async (tx) => {
        const row = await insertArticle(tx, { ...values, authorId: context.session.user.id });
        await context.audit({ action: "article.create", entityType: "article", entityId: row.id, summary: `Created draft "${row.title}"` }, tx);
        return row;
      });
      return actionOk("Draft saved. Publish it when it is ready.", `/admin/news/${created.id}`);
    }

    const existing = await getArticle(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    if (existing.status !== "draft" && !context.can("news:publish")) return actionFail(DRAFTS_ONLY_MESSAGE);
    if (existing.status === "published") {
      const problem = publishProblem(values);
      if (problem) return actionFail(CHECK_FIELDS_MESSAGE, { body: problem });
    }
    // A live article always has a publication date: clearing the field keeps the one it has.
    const toSave = existing.status === "published" && !values.publishedAt ? { ...values, publishedAt: existing.publishedAt } : values;

    await context.db.transaction(async (tx) => {
      await updateArticle(tx, id, toSave);
      await context.audit({ action: "article.update", entityType: "article", entityId: id, summary: `Edited "${values.title}"` }, tx);
    });
    if (existing.status === "published") context.refresh(CACHE_TAGS.articles);
    return actionOk(existing.status === "published" ? "Changes saved and live on the site." : "Changes saved.");
  });
}

export async function changeArticleStatus(formData: FormData): Promise<ActionResult> {
  return runAdminAction("news:publish", async (context) => {
    const parsed = parseForm(statusChangeSchema, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);
    const { id, status } = parsed.data;

    const existing = await getArticle(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    if (existing.status === status) return actionOk("Nothing to change.");
    if (status === "published") {
      const problem = publishProblem(existing);
      if (problem) return actionFail(problem);
    }

    const update = statusUpdate(status, existing.publishedAt, context.now);
    const message = statusChangeMessage("Article", status, update.publishedAt, context.now);
    await context.db.transaction(async (tx) => {
      await setArticleStatus(tx, id, update);
      await context.audit(
        { action: statusAuditAction("article", existing.status, status), entityType: "article", entityId: id, summary: `"${existing.title}": ${existing.status} to ${status}` },
        tx,
      );
    });
    context.refresh(CACHE_TAGS.articles);
    return actionOk(message);
  });
}

export async function deleteArticle(formData: FormData): Promise<ActionResult> {
  return runAdminAction("news:publish", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const deleted = await context.db.transaction(async (tx) => {
      const row = await deleteArticleRow(tx, parsed.data.id);
      if (row) await context.audit({ action: "article.delete", entityType: "article", entityId: row.id, summary: `Deleted "${row.title}" (${row.status})` }, tx);
      return row;
    });
    if (!deleted) return actionFail(NOT_FOUND_MESSAGE);
    if (deleted.status === "published") context.refresh(CACHE_TAGS.articles);
    return actionOk("Article deleted.", "/admin/news");
  });
}

/* ---------- Categories ---------- */

export async function saveCategory(formData: FormData): Promise<ActionResult> {
  return runAdminAction("news:publish", async (context) => {
    const parsed = parseForm(categoryFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, ...values } = parsed.data;

    const saved = await context.db.transaction(async (tx) => {
      const row = id ? await updateCategory(tx, id, values) : await insertCategory(tx, values);
      if (row) {
        await context.audit(
          { action: id ? "news_category.update" : "news_category.create", entityType: "news_category", entityId: row.id, summary: `${id ? "Edited" : "Created"} category "${row.name}"` },
          tx,
        );
      }
      return row;
    });
    if (!saved) return actionFail(NOT_FOUND_MESSAGE);
    context.refresh(CACHE_TAGS.articles);
    return actionOk(id ? "Category saved." : "Category added.", "/admin/news/categories");
  });
}

export async function deleteCategory(formData: FormData): Promise<ActionResult> {
  return runAdminAction("news:publish", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const deleted = await context.db.transaction(async (tx) => {
      const row = await deleteCategoryRow(tx, parsed.data.id);
      if (row) await context.audit({ action: "news_category.delete", entityType: "news_category", entityId: row.id, summary: `Deleted category "${row.name}"` }, tx);
      return row;
    });
    if (!deleted) return actionFail(NOT_FOUND_MESSAGE);
    context.refresh(CACHE_TAGS.articles);
    return actionOk("Category deleted. Its articles are now uncategorised.", "/admin/news/categories");
  });
}
