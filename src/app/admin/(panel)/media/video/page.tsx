import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied, PageHeader } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { addVideo } from "@/features/admin/media/actions";
import { videoFormItems } from "@/features/admin/media/schema";
import { requirePagePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";

export const metadata: Metadata = { title: "Add a video" };
export const instant = false;

export default async function AddVideoPage() {
  const { session, allowed } = await requirePagePermission("media:upload");
  if (!allowed) return <AccessDenied what="the media library" />;

  return (
    <>
      <PageHeader
        title="Add a video link"
        description="Link a video the club has published on YouTube or Vimeo. It can then be added to galleries."
        back={{ href: "/admin/media", label: "Media library" }}
      />
      <ResourceForm
        action={addVideo}
        items={videoFormItems(can(session.user.role, "media:manage"))}
        submitLabel="Add video"
        idPrefix="video"
        secondary={
          <Button asChild variant="ghost">
            <Link href="/admin/media">Cancel</Link>
          </Button>
        }
      />
    </>
  );
}
