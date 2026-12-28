import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied, PageHeader } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { saveMilestone } from "@/features/admin/history/actions";
import { MILESTONE_FORM_ITEMS } from "@/features/admin/history/schema";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "New milestone" };
export const instant = false;

export default async function NewMilestonePage() {
  const { allowed } = await requirePagePermission("club:manage");
  if (!allowed) return <AccessDenied what="the club history" />;

  return (
    <>
      <PageHeader title="New milestone" description="Saved as a private draft. Publish it once the club has confirmed it." back={{ href: "/admin/history", label: "Club history" }} />
      <ResourceForm
        action={saveMilestone}
        items={MILESTONE_FORM_ITEMS}
        submitLabel="Save draft"
        idPrefix="milestone"
        secondary={
          <Button asChild variant="ghost">
            <Link href="/admin/history">Cancel</Link>
          </Button>
        }
      />
    </>
  );
}
