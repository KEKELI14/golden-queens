import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied, PageHeader } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { saveGallery } from "@/features/admin/galleries/actions";
import { galleryFormItems } from "@/features/admin/galleries/schema";
import { listImageOptions } from "@/features/admin/media-options";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "New gallery" };
export const instant = false;

export default async function NewGalleryPage() {
  const { allowed } = await requirePagePermission("media:manage");
  if (!allowed) return <AccessDenied what="galleries" />;

  const images = await listImageOptions(getDb());

  return (
    <>
      <PageHeader title="New gallery" description="Saved as a private draft. Add photos and videos after saving." back={{ href: "/admin/galleries", label: "Galleries" }} />
      <ResourceForm
        action={saveGallery}
        items={galleryFormItems(images)}
        submitLabel="Save draft"
        idPrefix="gallery"
        secondary={
          <Button asChild variant="ghost">
            <Link href="/admin/galleries">Cancel</Link>
          </Button>
        }
      />
    </>
  );
}
