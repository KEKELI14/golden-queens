import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/action-button";
import { AccessDenied, DetailList, PageHeader, Panel, StatusBadge } from "@/components/admin/page-parts";
import { EmailLink, orNotGiven, PhoneLink, PrivacyNotice, Writing } from "@/components/admin/private-details";
import { ResourceForm } from "@/components/admin/resource-form";
import { getDb } from "@/db/client";
import { deleteApplication, reviewApplication } from "@/features/admin/applications/actions";
import { applicationReviewValues, getApplication, type ApplicationDetail } from "@/features/admin/applications/repository";
import { APPLICATION_REVIEW_ITEMS, APPLICATION_STATUS_LABELS, APPLICATION_STATUS_TONES, applicantAge } from "@/features/admin/applications/schema";
import { recordId } from "@/features/admin/form-input";
import { choiceLabel, EDUCATION_STATUSES, EXPERIENCE_LEVELS, GUARDIAN_RELATIONSHIPS, HOW_HEARD, POSITION_CHOICES } from "@/features/recruitment/options";
import { requirePagePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { formatAdminDateTime, formatLongDate, toClubIsoDate } from "@/lib/format";

export const metadata: Metadata = { title: "Player application" };
export const instant = false;

function yesNo(value: boolean): string {
  return value ? "Yes" : "No";
}

function PlayerPanel({ application }: { application: ApplicationDetail }) {
  const age = applicantAge(application.dateOfBirth, toClubIsoDate(new Date()), toClubIsoDate(application.createdAt));
  const born = formatLongDate(new Date(`${application.dateOfBirth}T00:00:00Z`));
  return (
    <Panel title="The player">
      <DetailList
        items={[
          { label: "Date of birth", value: `${born} (${age.now} today)` },
          { label: "Age when she applied", value: String(age.whenApplied) },
          { label: "Area", value: application.area },
          { label: "Preferred position", value: choiceLabel(POSITION_CHOICES, application.preferredPosition) ?? "No preference" },
          { label: "Football so far", value: orNotGiven(choiceLabel(EXPERIENCE_LEVELS, application.experienceLevel)) },
          { label: "Current or last club", value: orNotGiven(application.currentClub) },
          { label: "School or work", value: orNotGiven(choiceLabel(EDUCATION_STATUSES, application.educationStatus) ?? application.educationStatus) },
          { label: "Heard about the club through", value: orNotGiven(choiceLabel(HOW_HEARD, application.howHeard) ?? application.howHeard) },
        ]}
      />
      <div className="mt-6 grid gap-6 border-t border-stone-200 pt-6 md:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold text-navy-950">Her football experience</h3>
          <div className="mt-2 text-sm text-charcoal-800">
            <Writing text={application.experience} />
          </div>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-navy-950">About her</h3>
          <div className="mt-2 text-sm text-charcoal-800">
            <Writing text={application.aboutPlayer} />
          </div>
        </div>
      </div>
    </Panel>
  );
}

function ContactPanel({ application }: { application: ApplicationDetail }) {
  const byGuardian = application.consentGivenBy === "guardian";
  const guardianItems = byGuardian
    ? [
        { label: "Parent or guardian", value: orNotGiven(application.guardianName) },
        {
          label: "Relationship",
          value: orNotGiven(choiceLabel(GUARDIAN_RELATIONSHIPS, application.guardianRelationship) ?? application.guardianRelationship),
        },
        { label: "Their phone", value: <PhoneLink phone={application.guardianPhone} /> },
        { label: "Their email", value: <EmailLink email={application.guardianEmail} /> },
      ]
    : [];
  const playerItems =
    application.phone || application.email || !byGuardian
      ? [
          { label: "Player's phone", value: <PhoneLink phone={application.phone} /> },
          { label: "Player's email", value: <EmailLink email={application.email} /> },
        ]
      : [];
  return (
    <Panel title="Contact">
      <p className="mb-4 max-w-2xl text-sm leading-relaxed text-stone-600">
        {byGuardian
          ? "A parent or guardian completed this application. Contact the family through them, not the player directly."
          : "The player completed this application herself."}
      </p>
      <DetailList items={[...guardianItems, ...playerItems]} />
    </Panel>
  );
}

function ConsentPanel({ application }: { application: ApplicationDetail }) {
  return (
    <Panel title="Consent">
      <DetailList
        items={[
          { label: "Given by", value: application.consentGivenBy === "guardian" ? "Parent or guardian" : "The player (18 or over)" },
          { label: "Recorded", value: formatAdminDateTime(application.consentedAt) },
          { label: "Club may hold and use these details", value: yesNo(application.consentDataProcessing) },
          { label: "Read the safeguarding commitments", value: yesNo(application.consentSafeguarding) },
          {
            label: "Photos and video of her",
            value: application.consentPhotography ? "Allowed" : <span className="font-medium text-crimson-800">Not allowed: do not publish her image</span>,
          },
        ]}
      />
    </Panel>
  );
}

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed, session } = await requirePagePermission("applications:view");
  if (!allowed) return <AccessDenied what="player applications" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const application = await getApplication(getDb(), parsed.data.id);
  if (!application) notFound();

  const canManage = can(session.user.role, "applications:manage");
  const canErase = can(session.user.role, "applications:delete");
  const age = applicantAge(application.dateOfBirth, toClubIsoDate(new Date()), toClubIsoDate(application.createdAt));
  const reviewed = application.reviewedAt
    ? `Last updated by ${application.reviewerName ?? "a former administrator"} on ${formatAdminDateTime(application.reviewedAt)}.`
    : "Nobody has reviewed this application yet.";

  return (
    <>
      <PageHeader
        eyebrow={`Application ${application.reference}`}
        title={`${application.firstName} ${application.lastName}`}
        back={{ href: "/admin/applications", label: "Player applications" }}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={APPLICATION_STATUS_TONES[application.status]}>{APPLICATION_STATUS_LABELS[application.status]}</StatusBadge>
            {age.isMinor ? <StatusBadge tone="info">Under 18</StatusBadge> : null}
            <span className="text-sm text-stone-600">Received {formatAdminDateTime(application.createdAt)}</span>
          </div>
        }
      />

      <PrivacyNotice>
        Private: keep these details inside the club. Do not forward, screenshot or share them, and never publish anything about an applicant.
      </PrivacyNotice>

      <div className="grid gap-6">
        <PlayerPanel application={application} />
        <ContactPanel application={application} />
        <ConsentPanel application={application} />
        <Panel title="Review">
          <p className="mb-4 text-sm text-stone-600">{reviewed}</p>
          {canManage ? (
            <ResourceForm
              action={reviewApplication}
              items={APPLICATION_REVIEW_ITEMS}
              values={applicationReviewValues(application)}
              hidden={{ id: application.id }}
              submitLabel="Save review"
              idPrefix="application"
            />
          ) : (
            <DetailList
              columns={1}
              items={[
                { label: "Status", value: APPLICATION_STATUS_LABELS[application.status] },
                { label: "Club notes", value: <Writing text={application.adminNotes} /> },
              ]}
            />
          )}
        </Panel>
      </div>

      {canErase ? (
        <Panel title="Erase this application" className="mt-10 border-crimson-200">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
              For a request to remove the family&apos;s details, or once the club no longer needs them. Every detail is removed permanently; the audit
              log keeps only the reference.
            </p>
            <ActionButton
              action={deleteApplication}
              payload={{ id: application.id }}
              variant="destructive"
              confirm={{
                title: `Erase application ${application.reference}?`,
                description: "All of the player's and family's details are removed permanently. This cannot be undone.",
                confirmLabel: "Erase application",
                destructive: true,
              }}
            >
              Erase application
            </ActionButton>
          </div>
        </Panel>
      ) : null}
    </>
  );
}
