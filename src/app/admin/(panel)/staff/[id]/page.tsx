import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { ActionButton } from "@/components/admin/action-button";
import { ContentStatusActions } from "@/components/admin/content-status-actions";
import { AccessDenied, ContentStatusBadge, DemoBadge, PageHeader, Panel, StatusBadge } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { recordId } from "@/features/admin/form-input";
import { listImageOptions } from "@/features/admin/media-options";
import { changeStaffStatus, deleteStaff, saveStaffMember } from "@/features/admin/staff/actions";
import { getStaffMember, staffFormValues } from "@/features/admin/staff/repository";
import { staffFormItems } from "@/features/admin/staff/schema";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Edit staff member" };
export const instant = false;

export default async function EditStaffPage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await requirePagePermission("team:manage");
  if (!allowed) return <AccessDenied what="the technical team" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const db = getDb();
  const [member, images] = await Promise.all([getStaffMember(db, parsed.data.id), listImageOptions(db)]);
  if (!member) notFound();

  return (
    <>
      <PageHeader
        eyebrow={member.roleTitle}
        title={member.name}
        back={{ href: "/admin/staff", label: "Technical team" }}
        description={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <ContentStatusBadge status={member.status} />
            {member.isDemo ? <DemoBadge /> : null}
            {member.publicationConsent ? (
              <StatusBadge tone="success">Consent recorded{member.consentRecordedAt ? ` ${formatAdminDateTime(member.consentRecordedAt)}` : ""}</StatusBadge>
            ) : (
              <StatusBadge tone="warning">No consent on record: cannot be published</StatusBadge>
            )}
          </div>
        }
        actions={
          <>
            {member.status === "published" ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/team/staff" target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                  View on site
                </Link>
              </Button>
            ) : null}
            <ContentStatusActions id={member.id} status={member.status} action={changeStaffStatus} noun="profile" />
          </>
        }
      />

      <ResourceForm
        action={saveStaffMember}
        items={staffFormItems(images)}
        values={staffFormValues(member)}
        hidden={{ id: member.id }}
        submitLabel={member.status === "published" ? "Save and update the site" : "Save changes"}
        idPrefix="staff"
      />

      <Panel title="Delete this profile" className="mt-10 border-crimson-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
            For someone who has left the club, archive the profile instead: it leaves the site and the record is kept.
          </p>
          <ActionButton
            action={deleteStaff}
            payload={{ id: member.id }}
            variant="destructive"
            confirm={{
              title: `Delete ${member.name}'s profile for good?`,
              description: "The profile and everything in it is removed permanently. This cannot be undone.",
              confirmLabel: "Delete profile",
              destructive: true,
            }}
          >
            Delete profile
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
