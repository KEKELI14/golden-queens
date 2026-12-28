import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/action-button";
import { AccessDenied, PageHeader, Panel } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { getDb } from "@/db/client";
import { recordId } from "@/features/admin/form-input";
import { deleteCategory, saveCategory } from "@/features/admin/news/actions";
import { categoryFormValues, getCategory } from "@/features/admin/news/repository";
import { CATEGORY_FORM_ITEMS } from "@/features/admin/news/schema";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Edit category" };
export const instant = false;

export default async function EditCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await requirePagePermission("news:publish");
  if (!allowed) return <AccessDenied what="news categories" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const category = await getCategory(getDb(), parsed.data.id);
  if (!category) notFound();

  return (
    <>
      <PageHeader eyebrow="News category" title={category.name} back={{ href: "/admin/news/categories", label: "News categories" }} />
      <ResourceForm
        action={saveCategory}
        items={CATEGORY_FORM_ITEMS}
        values={categoryFormValues(category)}
        hidden={{ id: category.id }}
        submitLabel="Save category"
        idPrefix="category"
      />
      <Panel title="Delete this category" className="mt-10 border-crimson-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
            Its articles are kept and become uncategorised. Links to the category page stop working.
          </p>
          <ActionButton
            action={deleteCategory}
            payload={{ id: category.id }}
            variant="destructive"
            confirm={{
              title: `Delete "${category.name}"?`,
              description: "The category is removed. Its articles stay, without a category. This cannot be undone.",
              confirmLabel: "Delete category",
              destructive: true,
            }}
          >
            Delete category
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
