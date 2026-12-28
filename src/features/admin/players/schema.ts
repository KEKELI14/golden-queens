import { z } from "zod";
import { RESERVED_PLAYER_SLUGS } from "@/db/schema";
import { POSITION_LABELS, PREFERRED_FOOT_LABELS, SQUAD_LABELS } from "@/features/players/labels";
import { slugify } from "@/lib/slug";
import { optionsFrom, type FormItem } from "../form-fields";
import {
  checkbox,
  choice,
  integerOr,
  optionalBlock,
  optionalChoice,
  optionalDate,
  optionalId,
  optionalInteger,
  optionalLine,
  requiredLine,
  slugInput,
  slugProblem,
} from "../form-input";
import type { ImageOption } from "../media-options";

export const POSITIONS = ["goalkeeper", "defender", "midfielder", "forward"] as const;
export const SQUADS = ["first_team", "development", "academy"] as const;
export const FEET = ["left", "right", "both"] as const;
export const CONSENT_GIVERS = ["player", "guardian"] as const;
export type SquadValue = (typeof SQUADS)[number];

export const CONSENT_GIVER_LABELS: Record<(typeof CONSENT_GIVERS)[number], string> = {
  player: "The player (18 or over)",
  guardian: "A parent or guardian",
};

export const playerFormSchema = z
  .object({
    id: optionalId,
    firstName: requiredLine("Add a first name.", 60),
    lastName: requiredLine("Add a last name.", 60),
    knownAs: optionalLine(40),
    slug: slugInput,
    shirtNumber: optionalInteger(1, 99, "Shirt numbers run from 1 to 99."),
    position: choice(POSITIONS, "Choose a position."),
    positionDetail: optionalLine(60),
    squad: choice(SQUADS, "Choose a squad."),
    preferredFoot: optionalChoice(FEET, "Choose left, right or both."),
    nationality: optionalLine(60),
    joinedOn: optionalDate("Enter the date she joined, or leave it blank."),
    bio: optionalBlock(2000),
    footballBackground: optionalBlock(1500),
    developmentFocus: optionalBlock(1000),
    photoId: optionalId,
    sortOrder: integerOr(0, 0, 999, "Enter a whole number from 0 to 999."),
    publicationConsent: checkbox,
    consentGivenBy: optionalChoice(CONSENT_GIVERS, "Choose who gave consent."),
    consentNote: optionalBlock(500),
  })
  .transform((input) => ({ ...input, slug: input.slug || slugify(`${input.firstName} ${input.lastName}`) }))
  .superRefine((input, context) => {
    const problem = slugProblem(input.slug, RESERVED_PLAYER_SLUGS);
    if (problem) context.addIssue({ code: "custom", path: ["slug"], message: problem });
    if (input.publicationConsent && !input.consentGivenBy) {
      context.addIssue({ code: "custom", path: ["consentGivenBy"], message: "Say who gave consent: the player, or a parent or guardian if she is under 18." });
    }
  });

export type PlayerFormInput = z.output<typeof playerFormSchema>;
export type PlayerValues = Omit<PlayerFormInput, "id">;

/** A profile can go live only with recorded consent; the database enforces the same rule. */
export function playerPublishProblem(player: { publicationConsent: boolean; consentGivenBy: string | null }): string | null {
  if (!player.publicationConsent || !player.consentGivenBy) {
    return "Record publication consent before publishing: tick consent and say who gave it, then save.";
  }
  return null;
}

export function playerFormItems(images: readonly ImageOption[]): FormItem[] {
  return [
    { kind: "section", title: "Player" },
    { kind: "text", name: "firstName", label: "First name", required: true, maxLength: 60, width: "third" },
    { kind: "text", name: "lastName", label: "Last name", required: true, maxLength: 60, width: "third" },
    { kind: "text", name: "knownAs", label: "Known as", maxLength: 40, width: "third", hint: "A nickname shown with her name, if she uses one." },
    { kind: "select", name: "position", label: "Position", required: true, width: "third", options: optionsFrom(POSITION_LABELS), placeholder: "Choose…" },
    { kind: "text", name: "positionDetail", label: "Role on the pitch", maxLength: 60, width: "third", placeholder: "Centre-back" },
    { kind: "select", name: "squad", label: "Squad", required: true, width: "third", options: optionsFrom(SQUAD_LABELS), placeholder: "Choose…" },
    { kind: "text", inputType: "number", name: "shirtNumber", label: "Shirt number", min: 1, max: 99, width: "third" },
    { kind: "select", name: "preferredFoot", label: "Preferred foot", width: "third", options: optionsFrom(PREFERRED_FOOT_LABELS), placeholder: "Not given" },
    { kind: "text", name: "nationality", label: "Nationality", maxLength: 60, width: "third", placeholder: "Ghanaian" },
    { kind: "text", inputType: "date", name: "joinedOn", label: "Joined the club", width: "third" },
    {
      kind: "text",
      name: "slug",
      label: "URL slug",
      maxLength: 80,
      width: "third",
      hint: "/team/… Left blank, it is made from her name.",
    },
    { kind: "text", inputType: "number", name: "sortOrder", label: "Order in her group", min: 0, max: 999, width: "third", hint: "Lower numbers come first." },
    { kind: "section", title: "Profile", description: "Written for the public profile. Leave out anything private: no dates of birth, schools, addresses or contact details." },
    { kind: "image", name: "photoId", label: "Photo", options: images, placeholder: "No photo", width: "half", hint: "Only photos with publication consent confirmed in the media library are listed." },
    { kind: "textarea", name: "bio", label: "About her", rows: 5, maxLength: 2000 },
    { kind: "textarea", name: "footballBackground", label: "Football background", rows: 3, maxLength: 1500, hint: "How she came to the game and where she has played." },
    { kind: "textarea", name: "developmentFocus", label: "Development focus", rows: 3, maxLength: 1000, hint: "What she is working on, as the coaches would describe it publicly." },
    {
      kind: "section",
      title: "Consent to publish",
      description:
        "A profile can only be published with consent on record. For a player under 18 it must come from a parent or guardian. Withdrawing consent takes a published profile off the site at once.",
    },
    { kind: "checkbox", name: "publicationConsent", label: "Consent to publish this profile has been given", width: "half" },
    { kind: "select", name: "consentGivenBy", label: "Given by", width: "half", options: optionsFrom(CONSENT_GIVER_LABELS), placeholder: "Choose…" },
    { kind: "textarea", name: "consentNote", label: "Consent record", rows: 2, maxLength: 500, hint: "How it was given and where the record is kept, for example: signed form, filed with the welfare officer." },
  ];
}
