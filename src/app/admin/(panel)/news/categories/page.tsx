import type { Metadata } from "next";
import { AccessDenied, AdminTable, CELL_CLASS, EmptyState, PageHeader, Panel, RowLink, TableCard } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { getDb } from "@/db/client";
import { saveCategory } from "@/features/admin/news/actions";
import { listCategories } from "@/features/admin/news/repository";
import { CATEGORY_FORM_ITEMS } from "@/features/admin/news/schema";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "News categories" };
export const instant = false;

export default async function NewsCategoriesPage() {
  const { allowed } = await requirePagePermission("news:publish");
  if (!allowed) return <AccessDenied what="news categories" />;

  const categories = await listCategories(getDb());

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="News categories"
        description="Each category has its own page under /news/category. Empty categories are hidden from visitors."
        back={{ href: "/admin/news", label: "News" }}
      />
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        {categories.length === 0 ? (
          <EmptyState title="No categories yet">Add the first one with the form.</EmptyState>
        ) : (
          <TableCard>
            <AdminTable caption="News categories in display order" columns={[{ label: "Category" }, { label: "Articles" }, { label: "Order" }]}>
              {categories.map((category) => (
                <tr key={category.id} className="hover:bg-ivory-50">
                  <td className={CELL_CLASS}>
                    <RowLink href={`/admin/news/categories/${category.id}`} detail={`/news/category/${category.slug}`}>
                      {category.name}
                    </RowLink>
                  </td>
                  <td className={`${CELL_CLASS} text-stone-600 tabular-nums`}>{category.articleCount}</td>
                  <td className={`${CELL_CLASS} text-stone-600 tabular-nums`}>{category.sortOrder}</td>
                </tr>
              ))}
            </AdminTable>
          </TableCard>
        )}
        <Panel title="Add a category">
          <ResourceForm
            action={saveCategory}
            items={CATEGORY_FORM_ITEMS.map((item) => (item.kind === "section" ? item : { ...item, width: "full" as const }))}
            submitLabel="Add category"
            resetOnSuccess
            idPrefix="category"
          />
        </Panel>
      </div>
    </>
  );
}
