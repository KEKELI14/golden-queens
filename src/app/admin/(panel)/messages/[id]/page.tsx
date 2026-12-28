import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/action-button";
import { AccessDenied, DetailList, PageHeader, Panel, StatusBadge } from "@/components/admin/page-parts";
import { EmailLink, PhoneLink, PrivacyNotice, Writing } from "@/components/admin/private-details";
import { ResourceForm } from "@/components/admin/resource-form";
import { getDb } from "@/db/client";
import { recordId } from "@/features/admin/form-input";
import { deleteMessage, reviewMessage } from "@/features/admin/inbox/actions";
import { getMessage, inboxReviewValues } from "@/features/admin/inbox/repository";
import { INBOX_REVIEW_ITEMS, INBOX_STATUS_LABELS, INBOX_STATUS_TONES } from "@/features/admin/inbox/schema";
import { CONTACT_TOPICS } from "@/features/enquiries/options";
import { choiceLabel } from "@/lib/forms/fields";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Contact message" };
export const instant = false;

export default async function MessagePage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await requirePagePermission("enquiries:manage");
  if (!allowed) return <AccessDenied what="contact messages" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const message = await getMessage(getDb(), parsed.data.id);
  if (!message) notFound();

  const handled = message.handlerName
    ? `Last updated by ${message.handlerName} on ${formatAdminDateTime(message.updatedAt)}.`
    : "Nobody has picked this message up yet.";
  const aboutMedia = message.topic === "media";

  return (
    <>
      <PageHeader
        eyebrow={`Message ${message.reference}`}
        title={message.subject}
        back={{ href: "/admin/messages", label: "Contact messages" }}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={INBOX_STATUS_TONES[message.status]}>{INBOX_STATUS_LABELS[message.status]}</StatusBadge>
            <span className="text-sm text-stone-600">Received {formatAdminDateTime(message.createdAt)}</span>
          </div>
        }
      />

      {aboutMedia ? (
        <PrivacyNotice>
          This message is about photos, videos or consent. If someone asks for an image to come down, untick its consent in the media library straight
          away: the site stops showing it at once. Then reply.
        </PrivacyNotice>
      ) : null}

      <div className="grid gap-6">
        <Panel title="From">
          <DetailList
            items={[
              { label: "Name", value: message.name },
              { label: "Topic", value: choiceLabel(CONTACT_TOPICS, message.topic) ?? message.topic },
              { label: "Email", value: <EmailLink email={message.email} /> },
              { label: "Phone", value: <PhoneLink phone={message.phone} /> },
            ]}
          />
        </Panel>
        <Panel title="Their message">
          <div className="max-w-3xl text-sm text-charcoal-800">
            <Writing text={message.message} />
          </div>
        </Panel>
        <Panel title="Follow-up">
          <p className="mb-4 text-sm text-stone-600">{handled}</p>
          <ResourceForm
            action={reviewMessage}
            items={INBOX_REVIEW_ITEMS}
            values={inboxReviewValues(message)}
            hidden={{ id: message.id }}
            submitLabel="Save"
            idPrefix="message"
          />
        </Panel>
      </div>

      <Panel title="Delete this message" className="mt-10 border-crimson-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
            For spam, or when the sender asks the club to remove their details. To keep the record, close it instead.
          </p>
          <ActionButton
            action={deleteMessage}
            payload={{ id: message.id }}
            variant="destructive"
            confirm={{
              title: `Delete message ${message.reference}?`,
              description: "The message and the sender's details are removed permanently. This cannot be undone.",
              confirmLabel: "Delete message",
              destructive: true,
            }}
          >
            Delete message
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
