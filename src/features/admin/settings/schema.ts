import { z } from "zod";
import { FIELD_LIMITS, normalisePhone } from "@/lib/forms/fields";
import {
  contactSettingsSchema,
  GHANA,
  isPlatformUrl,
  locationSettingsSchema,
  MAX_DIRECTIONS_LENGTH,
  SOCIAL_PLATFORMS,
  toSocialLinks,
  type SocialLink,
  type SocialPlatform,
} from "@/lib/settings/schema";
import type { FormItem, FormValues } from "../form-fields";
import { checkbox, optionalBlock } from "../form-input";

/*
 * Admin forms for the club details kept in site_settings. What a form
 * produces is the exact value the public site reads back through
 * src/lib/settings/schema.ts, so a value that would not show publicly is
 * refused here rather than saved and silently ignored.
 */

/** Blank, or missing from the submission: not set. */
function blankToNull(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

const PHONE_MESSAGE = "Enter a phone number with 9 to 15 digits, like 024 123 4567 or +233 24 123 4567.";

const phoneField = z.preprocess(
  blankToNull,
  z
    .string()
    .max(FIELD_LIMITS.phone, PHONE_MESSAGE)
    .refine((value) => normalisePhone(value) !== null, PHONE_MESSAGE)
    .nullable(),
);

export const contactFormSchema = z.object({
  email: z.preprocess(blankToNull, z.email("Enter an email address, like info@example.org.").max(FIELD_LIMITS.email).nullable()),
  phone: phoneField,
  whatsapp: phoneField,
});

export type ContactSettingsValue = z.output<typeof contactFormSchema>;

export const SOCIAL_LABELS: Readonly<Record<SocialPlatform, { label: string; placeholder: string }>> = {
  instagram: { label: "Instagram", placeholder: "https://www.instagram.com/..." },
  facebook: { label: "Facebook", placeholder: "https://www.facebook.com/..." },
  x: { label: "X (Twitter)", placeholder: "https://x.com/..." },
  tiktok: { label: "TikTok", placeholder: "https://www.tiktok.com/@..." },
  youtube: { label: "YouTube", placeholder: "https://www.youtube.com/@..." },
  linkedin: { label: "LinkedIn", placeholder: "https://www.linkedin.com/company/..." },
  whatsapp: { label: "WhatsApp channel", placeholder: "https://whatsapp.com/channel/..." },
};

const urlField = z.preprocess(blankToNull, z.string().max(FIELD_LIMITS.url, `Keep the link under ${FIELD_LIMITS.url} characters.`).nullable());

export const socialFormSchema = z
  .object({
    instagram: urlField,
    facebook: urlField,
    x: urlField,
    tiktok: urlField,
    youtube: urlField,
    linkedin: urlField,
    whatsapp: urlField,
  } satisfies Record<SocialPlatform, typeof urlField>)
  .superRefine((values, context) => {
    for (const platform of SOCIAL_PLATFORMS) {
      const url = values[platform];
      if (url && !isPlatformUrl(platform, url)) {
        context.addIssue({
          code: "custom",
          path: [platform],
          message: `Paste the https link to the club's own ${SOCIAL_LABELS[platform].label} page.`,
        });
      }
    }
  })
  .transform((values): SocialLink[] =>
    SOCIAL_PLATFORMS.flatMap((platform) => {
      const url = values[platform];
      return url ? [{ platform, url: new URL(url).toString() }] : [];
    }),
  );

function coordinate(min: number, max: number, message: string) {
  return z.preprocess(
    (value) => (typeof value === "string" ? (value.trim() === "" ? undefined : Number(value.trim())) : value),
    z.number({ error: message }).min(min, message).max(max, message),
  );
}

export const locationFormSchema = z
  .object({
    latitude: coordinate(
      GHANA.minLatitude,
      GHANA.maxLatitude,
      `Enter the latitude in decimal degrees, between ${GHANA.minLatitude} and ${GHANA.maxLatitude} for Ghana (for example 5.6037).`,
    ),
    longitude: coordinate(
      GHANA.minLongitude,
      GHANA.maxLongitude,
      `Enter the longitude in decimal degrees, between ${GHANA.minLongitude} and ${GHANA.maxLongitude} for Ghana (for example -0.1870).`,
    ),
    directions: optionalBlock(MAX_DIRECTIONS_LENGTH),
    verified: checkbox.refine((value) => value, "Tick this only once someone from the club has checked the pin on a map."),
  })
  .transform(({ latitude, longitude, directions }) => ({ verified: true as const, latitude, longitude, directions }));

export type LocationSettingsValue = z.output<typeof locationFormSchema>;

/** The checks the public site applies when it reads a value back, run again before saving. */
export function isPublishable(key: "contact" | "social" | "location", value: unknown): boolean {
  if (key === "contact") return contactSettingsSchema.safeParse(value).success;
  if (key === "location") return locationSettingsSchema.safeParse(value).success;
  return Array.isArray(value) && toSocialLinks(value).length === value.length;
}

export const CONTACT_FORM_ITEMS: FormItem[] = [
  { kind: "text", inputType: "email", name: "email", label: "Email address", maxLength: FIELD_LIMITS.email, placeholder: "info@example.org", autoComplete: "off" },
  { kind: "text", name: "phone", label: "Phone number", maxLength: FIELD_LIMITS.phone, width: "half", placeholder: "024 123 4567", autoComplete: "off" },
  {
    kind: "text",
    name: "whatsapp",
    label: "WhatsApp number",
    maxLength: FIELD_LIMITS.phone,
    width: "half",
    placeholder: "024 123 4567",
    hint: "Linked through wa.me. Leave blank if the club does not use WhatsApp for enquiries.",
    autoComplete: "off",
  },
];

export const SOCIAL_FORM_ITEMS: FormItem[] = SOCIAL_PLATFORMS.map((platform) => ({
  kind: "text",
  inputType: "url",
  name: platform,
  label: SOCIAL_LABELS[platform].label,
  maxLength: FIELD_LIMITS.url,
  width: "half",
  placeholder: SOCIAL_LABELS[platform].placeholder,
}));

export const LOCATION_FORM_ITEMS: FormItem[] = [
  { kind: "text", name: "latitude", label: "Latitude", required: true, width: "half", placeholder: "5.6037", autoComplete: "off" },
  { kind: "text", name: "longitude", label: "Longitude", required: true, width: "half", placeholder: "-0.1870", autoComplete: "off" },
  {
    kind: "textarea",
    name: "directions",
    label: "Directions",
    rows: 3,
    maxLength: MAX_DIRECTIONS_LENGTH,
    hint: "Optional: landmarks, the gate to use, where to park.",
  },
  {
    kind: "checkbox",
    name: "verified",
    label: "Someone from the club has checked this pin on a map and it marks the pitch",
    hint: "The map is shown to the public only with this confirmation. Tick it again whenever you change the pin.",
  },
];

export function contactFormValues(stored: unknown): FormValues {
  const parsed = contactSettingsSchema.safeParse(stored);
  const value = parsed.success ? parsed.data : {};
  return { email: value.email ?? "", phone: value.phone ?? "", whatsapp: value.whatsapp ?? "" };
}

export function socialFormValues(stored: unknown): FormValues {
  const links = toSocialLinks(stored);
  return Object.fromEntries(SOCIAL_PLATFORMS.map((platform) => [platform, links.find((link) => link.platform === platform)?.url ?? ""]));
}

export function locationFormValues(stored: unknown): FormValues {
  const parsed = locationSettingsSchema.safeParse(stored);
  if (!parsed.success) return { latitude: "", longitude: "", directions: "", verified: false };
  return { latitude: String(parsed.data.latitude), longitude: String(parsed.data.longitude), directions: parsed.data.directions ?? "", verified: false };
}

/** "email, phone", for messages and the audit log. */
export function describeContact(value: ContactSettingsValue): string {
  const set = [value.email ? "email" : null, value.phone ? "phone" : null, value.whatsapp ? "WhatsApp" : null].filter(Boolean);
  return set.length === 0 ? "none" : set.join(", ");
}

export function describeSocials(links: readonly SocialLink[]): string {
  return links.length === 0 ? "none" : links.map((link) => SOCIAL_LABELS[link.platform].label).join(", ");
}
