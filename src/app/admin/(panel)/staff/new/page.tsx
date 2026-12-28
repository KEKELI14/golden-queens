import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied, PageHeader } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listImageOptions } from "@/features/admin/media-options";
import { saveStaffMember } from "@/features/admin/staff/actions";
import { staffFormItems } from "@/features/admin/staff/schema";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "New staff member" };
export const instant = false;

export default async function NewStaffPage() {
  const { allowed } = await requirePagePermission("team:manage");
  if (!allowed) return <AccessDenied what="the technical team" />;

  const images = await listImageOptions(getDb());

  return (
    <>
      <PageHeader
        title="New staff member"
        description="The profile is saved as a private draft. Publish it once their consent is recorded."
        back={{ href: "/admin/staff", label: "Technical team" }}
      />
      <ResourceForm
        action={saveStaffMember}
        items={staffFormItems(images)}
        values={{ department: "coaching" }}
        submitLabel="Save draft"
        idPrefix="staff"
        secondary={
          <Button asChild variant="ghost">
            <Link href="/admin/staff">Cancel</Link>
          </Button>
        }
      />
    </>
  );
}
