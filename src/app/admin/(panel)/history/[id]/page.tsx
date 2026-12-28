import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { ActionButton } from "@/components/admin/action-button";
import { ContentStatusActions } from "@/components/admin/content-status-actions";
import { AccessDenied, ContentStatusBadge, DemoBadge, PageHeader, Panel } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { recordId } from "@/features/admin/form-input";
import { changeMilestoneStatus, deleteMilestone, saveMilestone } from "@/features/admin/history/actions";
import { getMilestone, milestoneFormValues } from "@/features/admin/history/repository";
import { MILESTONE_FORM_ITEMS } from "@/features/admin/history/schema";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatMilestoneDate } from "@/lib/format";

export const metadata: Metadata = { title: "Edit milestone" };
export const instant = false;

export default async function EditMilestonePage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await requirePagePermission("club:manage");
  if (!allowed) return <AccessDenied what="the club history" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const milestone = await getMilestone(getDb(), parsed.data.id);
  if (!milestone) notFound();

  return (
    <>
      <PageHeader
        eyebrow={formatMilestoneDate(milestone.year, milestone.month)}
        title={milestone.title}
        back={{ href: "/admin/history", label: "Club history" }}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <ContentStatusBadge status={milestone.status} />
            {milestone.isDemo ? <DemoBadge /> : null}
          </div>
        }
        actions={
          <>
            {milestone.status === "published" ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/club" target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                  View on site
                </Link>
              </Button>
            ) : null}
            <ContentStatusActions id={milestone.id} status={milestone.status} action={changeMilestoneStatus} noun="milestone" />
          </>
        }
      />
      <ResourceForm
        action={saveMilestone}
        items={MILESTONE_FORM_ITEMS}
        values={milestoneFormValues(milestone)}
        hidden={{ id: milestone.id }}
        submitLabel={milestone.status === "published" ? "Save and update the site" : "Save changes"}
        idPrefix="milestone"
      />
      <Panel title="Delete this milestone" className="mt-10 border-crimson-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">To take it off the timeline but keep the record, unpublish or archive it instead.</p>
          <ActionButton
            action={deleteMilestone}
            payload={{ id: milestone.id }}
            variant="destructive"
            confirm={{ title: `Delete "${milestone.title}"?`, description: "The milestone is removed permanently. This cannot be undone.", confirmLabel: "Delete milestone", destructive: true }}
          >
            Delete milestone
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
