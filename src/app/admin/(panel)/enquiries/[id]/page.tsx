import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/action-button";
import { AccessDenied, DetailList, PageHeader, Panel, StatusBadge } from "@/components/admin/page-parts";
import { EmailLink, orNotGiven, PhoneLink, PrivacyNotice, WebsiteLink, Writing } from "@/components/admin/private-details";
import { ResourceForm } from "@/components/admin/resource-form";
import { getDb } from "@/db/client";
import { recordId } from "@/features/admin/form-input";
import { deleteEnquiry, reviewEnquiry } from "@/features/admin/inbox/actions";
import { getEnquiry, inboxReviewValues } from "@/features/admin/inbox/repository";
import { INBOX_REVIEW_ITEMS, INBOX_STATUS_LABELS, INBOX_STATUS_TONES } from "@/features/admin/inbox/schema";
import { PARTNER_TYPES, PARTNERSHIP_INTERESTS } from "@/features/enquiries/options";
import { choiceLabel } from "@/lib/forms/fields";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Partnership enquiry" };
export const instant = false;

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await requirePagePermission("enquiries:manage");
  if (!allowed) return <AccessDenied what="partnership enquiries" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const enquiry = await getEnquiry(getDb(), parsed.data.id);
  if (!enquiry) notFound();

  const interests = enquiry.interests.map((interest) => choiceLabel(PARTNERSHIP_INTERESTS, interest) ?? interest);
  const handled = enquiry.handlerName
    ? `Last updated by ${enquiry.handlerName} on ${formatAdminDateTime(enquiry.updatedAt)}.`
    : "Nobody has picked this enquiry up yet.";

  return (
    <>
      <PageHeader
        eyebrow={`Enquiry ${enquiry.reference}`}
        title={enquiry.organisation ?? enquiry.contactName}
        back={{ href: "/admin/enquiries", label: "Partnership enquiries" }}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={INBOX_STATUS_TONES[enquiry.status]}>{INBOX_STATUS_LABELS[enquiry.status]}</StatusBadge>
            <span className="text-sm text-stone-600">Received {formatAdminDateTime(enquiry.createdAt)}</span>
          </div>
        }
      />

      <PrivacyNotice>
        An enquiry is not a partnership. Do not name this organisation or show its logo anywhere on the site until the club has confirmed an agreement
        with them.
      </PrivacyNotice>

      <div className="grid gap-6">
        <Panel title="Who is asking">
          <DetailList
            items={[
              { label: "Kind of partner", value: choiceLabel(PARTNER_TYPES, enquiry.partnerType) ?? enquiry.partnerType },
              { label: "Organisation", value: orNotGiven(enquiry.organisation) },
              { label: "Contact", value: enquiry.contactName },
              { label: "Role", value: orNotGiven(enquiry.roleTitle) },
              { label: "Email", value: <EmailLink email={enquiry.email} /> },
              { label: "Phone", value: <PhoneLink phone={enquiry.phone} /> },
              { label: "Website", value: <WebsiteLink url={enquiry.website} /> },
              { label: "Interested in", value: interests.length > 0 ? interests.join(", ") : "Not said" },
            ]}
          />
        </Panel>
        <Panel title="Their message">
          <div className="max-w-3xl text-sm text-charcoal-800">
            <Writing text={enquiry.message} />
          </div>
        </Panel>
        <Panel title="Follow-up">
          <p className="mb-4 text-sm text-stone-600">{handled}</p>
          <ResourceForm
            action={reviewEnquiry}
            items={INBOX_REVIEW_ITEMS}
            values={inboxReviewValues(enquiry)}
            hidden={{ id: enquiry.id }}
            submitLabel="Save"
            idPrefix="enquiry"
          />
        </Panel>
      </div>

      <Panel title="Delete this enquiry" className="mt-10 border-crimson-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
            For spam, or when the sender asks the club to remove their details. To keep the record, close it instead.
          </p>
          <ActionButton
            action={deleteEnquiry}
            payload={{ id: enquiry.id }}
            variant="destructive"
            confirm={{
              title: `Delete enquiry ${enquiry.reference}?`,
              description: "The enquiry and the sender's details are removed permanently. This cannot be undone.",
              confirmLabel: "Delete enquiry",
              destructive: true,
            }}
          >
            Delete enquiry
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
