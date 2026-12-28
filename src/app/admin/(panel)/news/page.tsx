import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import {
  AccessDenied,
  AdminTable,
  CELL_CLASS,
  ContentStatusBadge,
  DemoBadge,
  EmptyState,
  ListToolbar,
  PageHeader,
  Pagination,
  RowLink,
  StatusBadge,
  TableCard,
} from "@/components/admin/page-parts";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { CONTENT_STATUS_FILTERS, CONTENT_STATUSES } from "@/features/admin/content-status";
import { parseListParams, type SearchParams } from "@/features/admin/list-params";
import { listAdminArticles } from "@/features/admin/news/repository";
import { requirePagePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { formatAdminDate, formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "News" };
export const instant = false;

const BASE_PATH = "/admin/news";

export default async function NewsListPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { session, allowed } = await requirePagePermission("news:write");
  if (!allowed) return <AccessDenied what="news" />;

  const params = parseListParams(await searchParams, CONTENT_STATUSES);
  const { rows, total, page, pageCount } = await listAdminArticles(getDb(), params);
  const canPublish = can(session.user.role, "news:publish");
  const filtered = Boolean(params.q || params.status);

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="News"
        description={
          canPublish
            ? "Write, publish and archive club news. Only published articles appear on the site."
            : "Write and edit drafts. A content administrator reviews and publishes them."
        }
        actions={
          <Button asChild variant="navy">
            <Link href={`${BASE_PATH}/new`}>
              <Plus aria-hidden />
              New article
            </Link>
          </Button>
        }
      />
      <ListToolbar basePath={BASE_PATH} params={params} searchLabel="Search headlines" statuses={CONTENT_STATUS_FILTERS} />

      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No articles match" : "No articles yet"}>
          {filtered ? "Try a different search or clear the filters." : "Start with a new article. It stays a draft until it is published."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable
            caption="News articles, most recently edited first"
            columns={[{ label: "Article" }, { label: "Category" }, { label: "Status" }, { label: "Published" }, { label: "Last edited" }]}
          >
            {rows.map((article) => (
              <tr key={article.id} className="hover:bg-ivory-50">
                <td className={`${CELL_CLASS} max-w-md`}>
                  <RowLink href={`${BASE_PATH}/${article.id}`} detail={`/news/${article.slug}`}>
                    {article.title}
                  </RowLink>
                </td>
                <td className={`${CELL_CLASS} text-stone-600`}>{article.categoryName ?? "None"}</td>
                <td className={CELL_CLASS}>
                  <div className="flex flex-wrap gap-1.5">
                    <ContentStatusBadge status={article.status} />
                    {article.isFeatured ? <StatusBadge tone="info">Featured</StatusBadge> : null}
                    {article.isDemo ? <DemoBadge /> : null}
                  </div>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>
                  {article.publishedAt ? formatAdminDate(article.publishedAt) : "Not yet"}
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>
                  {formatAdminDateTime(article.updatedAt)}
                  {article.authorName ? <div className="text-xs text-stone-500">Author: {article.authorName}</div> : null}
                </td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["article", "articles"]} />
    </>
  );
}
