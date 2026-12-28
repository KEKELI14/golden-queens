import { z } from "zod";
import { parseVideoUrl } from "@/features/media/video";
import type { FormItem } from "../form-fields";
import { checkbox, optionalBlock, optionalId, optionalLine, requiredLine } from "../form-input";

export const MEDIA_LIMITS = { altText: 300, caption: 400, credit: 120, consentNote: 500 } as const;

export const MEDIA_KINDS = ["image", "video"] as const;
export type MediaKindFilter = (typeof MEDIA_KINDS)[number];
export const MEDIA_KIND_FILTERS = [
  { value: "image", label: "Photos" },
  { value: "video", label: "Videos" },
] as const;

/**
 * Consent is the line between a photo in the library and a photo on the
 * site. Confirming it needs a description (for screen readers and search)
 * and a note of who gave permission, so the club can show it later.
 */
function consentRules(input: { usageConsentConfirmed: boolean; usageConsentNote: string | null; altText: string }, context: z.RefinementCtx) {
  if (!input.usageConsentConfirmed) return;
  if (!input.altText) {
    context.addIssue({ code: "custom", path: ["altText"], message: "Describe the photo before confirming consent: the description is read aloud to blind visitors." });
  }
  if (!input.usageConsentNote) {
    context.addIssue({
      code: "custom",
      path: ["usageConsentNote"],
      message: "Note who gave permission and when, for example: signed media consent forms on file for everyone shown, January 2027.",
    });
  }
}

const sharedFields = {
  altText: optionalLine(MEDIA_LIMITS.altText).transform((value) => value ?? ""),
  caption: optionalBlock(MEDIA_LIMITS.caption),
  credit: optionalLine(MEDIA_LIMITS.credit),
  usageConsentConfirmed: checkbox,
  usageConsentNote: optionalBlock(MEDIA_LIMITS.consentNote),
};

export const mediaDetailsSchema = z.object({ id: optionalId, ...sharedFields }).superRefine(consentRules);
export type MediaDetails = Omit<z.output<typeof mediaDetailsSchema>, "id">;

export const videoFormSchema = z
  .object({
    videoUrl: requiredLine("Paste the address of a YouTube or Vimeo video.", 300),
    ...sharedFields,
    altText: requiredLine("Give the video a short title or description.", MEDIA_LIMITS.altText),
  })
  .transform((input, context) => {
    const video = parseVideoUrl(input.videoUrl);
    if (!video) {
      context.addIssue({ code: "custom", path: ["videoUrl"], message: "Use a YouTube or Vimeo link that starts with https://, for example https://www.youtube.com/watch?v=…" });
      return z.NEVER;
    }
    return {
      altText: input.altText,
      caption: input.caption,
      credit: input.credit,
      usageConsentConfirmed: input.usageConsentConfirmed,
      usageConsentNote: input.usageConsentNote,
      videoProvider: video.provider,
      videoId: video.id,
    };
  })
  .superRefine(consentRules);

export type VideoValues = z.output<typeof videoFormSchema>;

const consentItems = (canConfirm: boolean): FormItem[] =>
  canConfirm
    ? [
        {
          kind: "section",
          title: "Permission to publish",
          description:
            "Until consent is confirmed this item stays in the library only: pages and galleries leave it out. Confirm only when the club holds permission from everyone identifiable, or a parent or guardian for anyone under 18.",
        },
        { kind: "checkbox", name: "usageConsentConfirmed", label: "The club has permission to publish this", width: "full" },
        {
          kind: "textarea",
          name: "usageConsentNote",
          label: "Consent record",
          rows: 3,
          maxLength: MEDIA_LIMITS.consentNote,
          hint: "Who gave permission and when. Required when consent is confirmed.",
        },
      ]
    : [
        {
          kind: "section",
          title: "Permission to publish",
          description: "A content administrator confirms consent before this item can appear on the site.",
        },
      ];

export function mediaDetailsItems(canConfirmConsent: boolean): FormItem[] {
  return [
    { kind: "section", title: "Description" },
    {
      kind: "text",
      name: "altText",
      label: "Description (alt text)",
      maxLength: MEDIA_LIMITS.altText,
      hint: "What the photo shows, in a sentence, for visitors who cannot see it. For example: Golden Queens players warming up on the Tuba astro turf.",
    },
    { kind: "textarea", name: "caption", label: "Caption", rows: 2, maxLength: MEDIA_LIMITS.caption, hint: "Shown under the photo in galleries." },
    { kind: "text", name: "credit", label: "Photographer or source", width: "half", maxLength: MEDIA_LIMITS.credit },
    ...consentItems(canConfirmConsent),
  ];
}

export function videoFormItems(canConfirmConsent: boolean): FormItem[] {
  return [
    {
      kind: "text",
      inputType: "url",
      name: "videoUrl",
      label: "Video address",
      required: true,
      maxLength: 300,
      placeholder: "https://www.youtube.com/watch?v=…",
      hint: "The video stays on YouTube or Vimeo; the site embeds it in privacy-enhanced mode.",
    },
    { kind: "text", name: "altText", label: "Title", required: true, maxLength: MEDIA_LIMITS.altText },
    { kind: "textarea", name: "caption", label: "Caption", rows: 2, maxLength: MEDIA_LIMITS.caption },
    { kind: "text", name: "credit", label: "Filmed by or source", width: "half", maxLength: MEDIA_LIMITS.credit },
    ...consentItems(canConfirmConsent),
  ];
}
