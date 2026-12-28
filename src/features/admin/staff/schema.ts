import { z } from "zod";
import { STAFF_DEPARTMENT_LABELS } from "@/features/staff/labels";
import { slugify } from "@/lib/slug";
import { optionsFrom, type FormItem } from "../form-fields";
import { checkbox, choice, integerOr, optionalBlock, optionalId, requiredLine, slugInput, slugProblem } from "../form-input";
import type { ImageOption } from "../media-options";

export const DEPARTMENTS = ["coaching", "goalkeeping", "performance", "medical", "welfare", "management", "operations"] as const;

export const MAX_QUALIFICATIONS = 12;
export const MAX_QUALIFICATION_LENGTH = 120;

/** One qualification per line, as typed in the form; list bullets and blank lines are dropped. */
const qualificationLines = optionalBlock(MAX_QUALIFICATIONS * (MAX_QUALIFICATION_LENGTH + 1))
  .transform((value) =>
    (value ?? "")
      .split("\n")
      .map((line) => line.replace(/^[-•*]\s*/, "").trim())
      .filter(Boolean),
  )
  .pipe(
    z
      .array(z.string().max(MAX_QUALIFICATION_LENGTH, `Keep each qualification under ${MAX_QUALIFICATION_LENGTH} characters.`))
      .max(MAX_QUALIFICATIONS, `List at most ${MAX_QUALIFICATIONS} qualifications.`),
  );

export const staffFormSchema = z
  .object({
    id: optionalId,
    name: requiredLine("Add a name.", 80),
    roleTitle: requiredLine("Add a role, for example Head Coach.", 80),
    department: choice(DEPARTMENTS, "Choose a department."),
    slug: slugInput,
    bio: optionalBlock(2000),
    qualifications: qualificationLines,
    photoId: optionalId,
    sortOrder: integerOr(0, 0, 999, "Enter a whole number from 0 to 999."),
    publicationConsent: checkbox,
    consentNote: optionalBlock(500),
  })
  .transform((input) => ({ ...input, slug: input.slug || slugify(input.name) }))
  .superRefine((input, context) => {
    const problem = slugProblem(input.slug);
    if (problem) context.addIssue({ code: "custom", path: ["slug"], message: problem });
  });

export type StaffValues = Omit<z.output<typeof staffFormSchema>, "id">;

export function staffPublishProblem(member: { publicationConsent: boolean }): string | null {
  return member.publicationConsent ? null : "Record their consent to appear on the site before publishing: tick consent, then save.";
}

export function staffFormItems(images: readonly ImageOption[]): FormItem[] {
  return [
    { kind: "section", title: "Staff member" },
    { kind: "text", name: "name", label: "Name", required: true, maxLength: 80, width: "half" },
    { kind: "text", name: "roleTitle", label: "Role", required: true, maxLength: 80, width: "half", placeholder: "Head Coach" },
    { kind: "select", name: "department", label: "Department", required: true, width: "third", options: optionsFrom(STAFF_DEPARTMENT_LABELS), placeholder: "Choose…" },
    { kind: "text", inputType: "number", name: "sortOrder", label: "Order in department", min: 0, max: 999, width: "third", hint: "Lower numbers come first." },
    { kind: "text", name: "slug", label: "URL slug", maxLength: 80, width: "third", hint: "Left blank, it is made from the name." },
    { kind: "section", title: "Profile" },
    { kind: "image", name: "photoId", label: "Photo", options: images, placeholder: "No photo", width: "half", hint: "Only photos with publication consent confirmed in the media library are listed." },
    { kind: "textarea", name: "bio", label: "About them", rows: 5, maxLength: 2000 },
    {
      kind: "textarea",
      name: "qualifications",
      label: "Qualifications",
      rows: 4,
      hint: "One per line, as awarded, for example: CAF C Licence. List only qualifications they hold.",
    },
    { kind: "section", title: "Consent to publish", description: "Staff appear on the site only with their agreement on record." },
    { kind: "checkbox", name: "publicationConsent", label: "They have agreed to appear on the site", width: "half" },
    { kind: "textarea", name: "consentNote", label: "Consent record", rows: 2, maxLength: 500, hint: "How and when they agreed, for example: by email to the club secretary." },
  ];
}
