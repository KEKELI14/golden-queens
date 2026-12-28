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
  TableCard,
} from "@/components/admin/page-parts";
import { Button } from "@/components/ui/button";
import { galleryCategoryLabel } from "@/content/gallery-categories";
import { getDb } from "@/db/client";
import { CONTENT_STATUS_FILTERS, CONTENT_STATUSES } from "@/features/admin/content-status";
import { listAdminGalleries } from "@/features/admin/galleries/repository";
import { parseListParams, type SearchParams } from "@/features/admin/list-params";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate } from "@/lib/format";

export const metadata: Metadata = { title: "Galleries" };
export const instant = false;

const BASE_PATH = "/admin/galleries";

export default async function GalleriesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("media:manage");
  if (!allowed) return <AccessDenied what="galleries" />;

  const params = parseListParams(await searchParams, CONTENT_STATUSES);
  const { rows, total, page, pageCount } = await listAdminGalleries(getDb(), params);
  const filtered = Boolean(params.q || params.status);

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Galleries"
        description="Collections of photos and videos on the media page. Only items with publication consent confirmed are ever shown."
        actions={
          <Button asChild variant="navy">
            <Link href={`${BASE_PATH}/new`}>
              <Plus aria-hidden />
              New gallery
            </Link>
          </Button>
        }
      />
      <ListToolbar basePath={BASE_PATH} params={params} searchLabel="Search galleries" statuses={CONTENT_STATUS_FILTERS} />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No galleries match" : "No galleries yet"}>
          {filtered ? "Try a different search or clear the filters." : "Upload photos to the media library, confirm consent, then gather them into a gallery."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable caption="Galleries, most recently edited first" columns={[{ label: "Gallery" }, { label: "Items" }, { label: "Status" }, { label: "Last edited" }]}>
            {rows.map((gallery) => (
              <tr key={gallery.id} className="hover:bg-ivory-50">
                <td className={CELL_CLASS}>
                  <RowLink
                    href={`${BASE_PATH}/${gallery.id}`}
                    detail={[gallery.category ? galleryCategoryLabel(gallery.category) : null, gallery.eventDate ? formatAdminDate(new Date(`${gallery.eventDate}T00:00:00Z`)) : null].filter(Boolean).join(" · ")}
                  >
                    {gallery.title}
                  </RowLink>
                </td>
                <td className={`${CELL_CLASS} tabular-nums text-stone-600`}>{gallery.itemCount}</td>
                <td className={CELL_CLASS}>
                  <div className="flex flex-wrap gap-1.5">
                    <ContentStatusBadge status={gallery.status} />
                    {gallery.isDemo ? <DemoBadge /> : null}
                  </div>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{formatAdminDate(gallery.updatedAt)}</td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["gallery", "galleries"]} />
    </>
  );
}
