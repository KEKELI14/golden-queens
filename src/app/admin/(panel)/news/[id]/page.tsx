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
import { recordId } from "@/features/admin/form-input";
import { listImageOptions } from "@/features/admin/media-options";
import { changeArticleStatus, deleteArticle, saveArticle } from "@/features/admin/news/actions";
import { articleFormValues, getArticle, listCategoryOptions } from "@/features/admin/news/repository";
import { articleFormItems } from "@/features/admin/news/schema";
import { requirePagePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Edit article" };
export const instant = false;

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { session, allowed } = await requirePagePermission("news:write");
  if (!allowed) return <AccessDenied what="news" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();

  const db = getDb();
  const [article, categories, images] = await Promise.all([getArticle(db, parsed.data.id), listCategoryOptions(db), listImageOptions(db)]);
  if (!article) notFound();

  const canPublish = can(session.user.role, "news:publish");
  const canEdit = canPublish || article.status === "draft";
  const now = new Date();
  const isLive = article.status === "published" && article.publishedAt !== null && article.publishedAt <= now;
  const isScheduled = article.status === "published" && article.publishedAt !== null && article.publishedAt > now;

  return (
    <>
      <PageHeader
        eyebrow="News article"
        title={article.title}
        back={{ href: "/admin/news", label: "News" }}
        description={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <ContentStatusBadge status={article.status} />
            {isScheduled ? <StatusBadge tone="info">Scheduled</StatusBadge> : null}
            {article.isDemo ? <DemoBadge /> : null}
            <span className="text-sm">
              {article.publishedAt ? `${isScheduled ? "Goes live" : "Published"} ${formatAdminDateTime(article.publishedAt)} · ` : null}
              Last edited {formatAdminDateTime(article.updatedAt)}
            </span>
          </div>
        }
        actions={
          <>
            {isLive ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/news/${article.slug}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                  View on site
                </Link>
              </Button>
            ) : null}
            {canPublish ? <ContentStatusActions id={article.id} status={article.status} action={changeArticleStatus} noun="article" /> : null}
          </>
        }
      />

      {canEdit ? (
        <ResourceForm
          action={saveArticle}
          items={articleFormItems({ categories, images })}
          values={articleFormValues(article)}
          hidden={{ id: article.id }}
          submitLabel={article.status === "published" ? "Save and update the site" : "Save changes"}
          idPrefix="article"
        />
      ) : (
        <Panel>
          <p className="text-sm leading-relaxed text-stone-600">
            This article is {article.status}. Your role can edit drafts only, so changes to it are made by a content administrator.
          </p>
        </Panel>
      )}

      {canPublish ? (
        <Panel title="Delete this article" className="mt-10 border-crimson-200">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
              Deleting removes the article for good, including from the site if it is published. To keep it but take it down, archive it instead.
            </p>
            <ActionButton
              action={deleteArticle}
              payload={{ id: article.id }}
              variant="destructive"
              confirm={{
                title: "Delete this article for good?",
                description: `"${article.title}" will be removed permanently. This cannot be undone.`,
                confirmLabel: "Delete article",
                destructive: true,
              }}
            >
              Delete article
            </ActionButton>
          </div>
        </Panel>
      ) : null}
    </>
  );
}
