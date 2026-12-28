import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { ActionButton } from "@/components/admin/action-button";
import { AccessDenied, PageHeader, Panel, StatusBadge } from "@/components/admin/page-parts";
import { PrivacyNotice } from "@/components/admin/private-details";
import { ResourceForm } from "@/components/admin/resource-form";
import { getDb } from "@/db/client";
import { removeLocationSetting, saveContactSettings, saveLocationSettings, saveSocialSettings } from "@/features/admin/settings/actions";
import { readStoredSettings, type StoredSetting } from "@/features/admin/settings/repository";
import {
  CONTACT_FORM_ITEMS,
  contactFormValues,
  isPublishable,
  LOCATION_FORM_ITEMS,
  locationFormValues,
  SOCIAL_FORM_ITEMS,
  socialFormValues,
} from "@/features/admin/settings/schema";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDateTime } from "@/lib/format";
import { locationSettingsSchema, mapLinks } from "@/lib/settings/schema";

export const metadata: Metadata = { title: "Site settings" };
export const instant = false;

type Key = "contact" | "social" | "location";

function SettingStatus({ settingKey, stored }: { settingKey: Key; stored: StoredSetting | undefined }) {
  if (!stored) return <StatusBadge tone="neutral">Not set</StatusBadge>;
  const valid = isPublishable(settingKey, stored.value);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {valid ? <StatusBadge tone="success">Shown on the site</StatusBadge> : <StatusBadge tone="danger">Not shown: the saved value is not valid</StatusBadge>}
      <span className="text-xs text-stone-600">
        Last changed {formatAdminDateTime(stored.updatedAt)}
        {stored.updatedByName ? ` by ${stored.updatedByName}` : ""}
      </span>
    </div>
  );
}

function LocationCheck({ stored }: { stored: StoredSetting | undefined }) {
  const parsed = stored ? locationSettingsSchema.safeParse(stored.value) : null;
  if (!parsed?.success) return null;
  const links = mapLinks(parsed.data);
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-ivory-50 px-4 py-3 text-sm">
      <p className="text-charcoal-800">
        The map shows a pin at{" "}
        <span className="font-medium tabular-nums text-navy-950">
          {parsed.data.latitude}, {parsed.data.longitude}
        </span>
        .{" "}
        <a className="inline-flex items-center gap-1 font-medium text-navy-800 underline underline-offset-2" href={links.openStreetMap} target="_blank" rel="noopener noreferrer">
          Check it on OpenStreetMap
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      </p>
      <ActionButton
        action={removeLocationSetting}
        payload={{}}
        variant="outline"
        size="sm"
        confirm={{
          title: "Remove the pitch location?",
          description: "The site stops showing the map and directions straight away. The Contact page keeps the ground's name and area.",
          confirmLabel: "Remove location",
          destructive: true,
        }}
      >
        Remove location
      </ActionButton>
    </div>
  );
}

export default async function SettingsPage() {
  const { allowed } = await requirePagePermission("settings:manage");
  if (!allowed) return <AccessDenied what="the site settings" />;

  const stored = await readStoredSettings(getDb());

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Site settings"
        description="Club details shown in the footer, on the Contact page and on the map. Each change is live as soon as it is saved."
      />

      <PrivacyNotice>
        Enter only details the club has confirmed it owns and checks. A blank field shows nothing on the site, which is better than a number or
        account nobody answers.
      </PrivacyNotice>

      <div className="grid gap-6">
        <Panel title="Contact details" actions={<SettingStatus settingKey="contact" stored={stored.contact} />}>
          <ResourceForm action={saveContactSettings} items={CONTACT_FORM_ITEMS} values={contactFormValues(stored.contact?.value)} submitLabel="Save contact details" idPrefix="contact" />
        </Panel>

        <Panel title="Social accounts" actions={<SettingStatus settingKey="social" stored={stored.social} />}>
          <p className="mb-5 max-w-2xl text-sm leading-relaxed text-stone-600">
            Paste the full https link to each official club account. Links to any other site are refused, so the footer can only ever point at the
            platform itself.
          </p>
          <ResourceForm action={saveSocialSettings} items={SOCIAL_FORM_ITEMS} values={socialFormValues(stored.social?.value)} submitLabel="Save social accounts" idPrefix="social" />
        </Panel>

        <Panel title="Pitch location" actions={<SettingStatus settingKey="location" stored={stored.location} />}>
          <p className="mb-5 max-w-2xl text-sm leading-relaxed text-stone-600">
            Until a pin is confirmed here, the Contact page names the ground without a map. To find the numbers, long-press the pitch in a maps app and
            copy the coordinates it shows.
          </p>
          <LocationCheck stored={stored.location} />
          <ResourceForm
            action={saveLocationSettings}
            items={LOCATION_FORM_ITEMS}
            values={locationFormValues(stored.location?.value)}
            submitLabel="Save location"
            idPrefix="location"
          />
        </Panel>
      </div>
    </>
  );
}
