import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied, PageHeader } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listImageOptions } from "@/features/admin/media-options";
import { saveArticle } from "@/features/admin/news/actions";
import { listCategoryOptions } from "@/features/admin/news/repository";
import { articleFormItems } from "@/features/admin/news/schema";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "New article" };
export const instant = false;

export default async function NewArticlePage() {
  const { allowed } = await requirePagePermission("news:write");
  if (!allowed) return <AccessDenied what="news" />;

  const db = getDb();
  const [categories, images] = await Promise.all([listCategoryOptions(db), listImageOptions(db)]);

  return (
    <>
      <PageHeader
        title="New article"
        description="It is saved as a draft. Nothing appears on the site until the article is published."
        back={{ href: "/admin/news", label: "News" }}
      />
      <ResourceForm
        action={saveArticle}
        items={articleFormItems({ categories, images })}
        submitLabel="Save draft"
        idPrefix="article"
        secondary={
          <Button asChild variant="ghost">
            <Link href="/admin/news">Cancel</Link>
          </Button>
        }
      />
    </>
  );
}
