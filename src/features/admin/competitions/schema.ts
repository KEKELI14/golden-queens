import { z } from "zod";
import { COMPETITION_KIND_LABELS } from "@/features/fixtures/presentation";
import { slugify } from "@/lib/slug";
import { optionsFrom, type FormItem } from "../form-fields";
import { checkbox, choice, integerOr, optionalDate, optionalId, optionalLine, requiredId, requiredInteger, requiredLine, slugInput, slugProblem } from "../form-input";

export const COMPETITION_KINDS = ["league", "cup", "tournament", "friendly"] as const;

/** A date typed as "2027-01-23", stored as midnight club time (GMT). */
const tableDate = optionalDate("Enter the date the table was correct on, or leave it blank.").transform((value) =>
  value ? new Date(`${value}T00:00:00Z`) : null,
);

export const competitionFormSchema = z
  .object({
    id: optionalId,
    name: requiredLine("Add the competition's name.", 100),
    shortName: optionalLine(30),
    slug: slugInput,
    kind: choice(COMPETITION_KINDS, "Choose league, cup, tournament or friendly."),
    season: optionalLine(20),
    standingsAsOf: tableDate,
    standingsSource: optionalLine(120),
  })
  .transform((input) => ({ ...input, slug: input.slug || slugify([input.name, input.season].filter(Boolean).join(" ")) }))
  .superRefine((input, context) => {
    const problem = slugProblem(input.slug);
    if (problem) context.addIssue({ code: "custom", path: ["slug"], message: problem });
  });

export type CompetitionValues = Omit<z.output<typeof competitionFormSchema>, "id">;

/** A table can go public only with rows to show and the date it was correct on. */
export function tablePublishProblem(competition: { standingsAsOf: Date | null }, rowCount: number): string | null {
  if (rowCount === 0) return "Add the table's rows before publishing it.";
  if (!competition.standingsAsOf) return "Enter the date the table was correct on, save, then publish.";
  return null;
}

const count = (label: string) => integerOr(0, 0, 999, `${label}: enter a whole number from 0 to 999.`);

export const standingFormSchema = z
  .object({
    id: optionalId,
    competitionId: requiredId("This competition could not be found. Reload the page and try again."),
    position: requiredInteger(1, 99, "Enter the position, from 1 to 99."),
    teamName: requiredLine("Add the team's name as the organiser gives it.", 80),
    isGoldenQueens: checkbox,
    played: count("Played"),
    won: count("Won"),
    drawn: count("Drawn"),
    lost: count("Lost"),
    goalsFor: count("Goals for"),
    goalsAgainst: count("Goals against"),
    points: integerOr(0, -99, 999, "Points: enter a whole number from -99 to 999."),
    note: optionalLine(120),
  })
  .superRefine((row, context) => {
    if (row.won + row.drawn + row.lost !== row.played) {
      context.addIssue({
        code: "custom",
        path: ["played"],
        message: `Won, drawn and lost add up to ${row.won + row.drawn + row.lost}, not ${row.played}. Check the figures against the official table.`,
      });
    }
  });

export type StandingValues = Omit<z.output<typeof standingFormSchema>, "id" | "competitionId">;

export const COMPETITION_FORM_ITEMS: FormItem[] = [
  { kind: "section", title: "Competition" },
  { kind: "text", name: "name", label: "Name", required: true, maxLength: 100, width: "half", hint: "As the organiser names it." },
  { kind: "text", name: "shortName", label: "Short name", maxLength: 30, width: "half", hint: "For tight spaces, for example on fixture cards." },
  { kind: "select", name: "kind", label: "Type", required: true, width: "third", options: optionsFrom(COMPETITION_KIND_LABELS), placeholder: "Choose…" },
  { kind: "text", name: "season", label: "Season", maxLength: 20, width: "third", placeholder: "2027" },
  { kind: "text", name: "slug", label: "URL slug", maxLength: 80, width: "third", hint: "Left blank, it is made from the name and season." },
  { kind: "section", title: "League table", description: "Enter the table exactly as the organiser publishes it. It stays private until you publish it." },
  { kind: "text", inputType: "date", name: "standingsAsOf", label: "Correct on", width: "half", hint: "The date of the official table these figures come from." },
  { kind: "text", name: "standingsSource", label: "Source", maxLength: 120, width: "half", placeholder: "Greater Accra Regional FA", hint: "Who published the table." },
];

export const STANDING_FORM_ITEMS: FormItem[] = [
  { kind: "text", inputType: "number", name: "position", label: "Position", required: true, min: 1, max: 99, width: "third" },
  { kind: "text", name: "teamName", label: "Team", required: true, maxLength: 80, width: "third" },
  { kind: "checkbox", name: "isGoldenQueens", label: "This row is Golden Queens", width: "third" },
  { kind: "text", inputType: "number", name: "played", label: "Played", min: 0, max: 999, width: "third" },
  { kind: "text", inputType: "number", name: "won", label: "Won", min: 0, max: 999, width: "third" },
  { kind: "text", inputType: "number", name: "drawn", label: "Drawn", min: 0, max: 999, width: "third" },
  { kind: "text", inputType: "number", name: "lost", label: "Lost", min: 0, max: 999, width: "third" },
  { kind: "text", inputType: "number", name: "goalsFor", label: "Goals for", min: 0, max: 999, width: "third" },
  { kind: "text", inputType: "number", name: "goalsAgainst", label: "Goals against", min: 0, max: 999, width: "third" },
  { kind: "text", inputType: "number", name: "points", label: "Points", min: -99, max: 999, width: "third", hint: "As published, after any deductions." },
  { kind: "text", name: "note", label: "Note", maxLength: 120, width: "full", placeholder: "3 points deducted", hint: "Shown under the table." },
];
