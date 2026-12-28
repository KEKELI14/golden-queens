import { z } from "zod";
import { CLUB_FOUNDING_YEAR } from "@/db/schema";
import type { FormItem } from "../form-fields";
import { integerOr, optionalBlock, optionalId, optionalInteger, requiredInteger, requiredLine } from "../form-input";

export const LATEST_MILESTONE_YEAR = 2100;

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const milestoneFormSchema = z.object({
  id: optionalId,
  year: requiredInteger(CLUB_FOUNDING_YEAR, LATEST_MILESTONE_YEAR, `Enter a year from ${CLUB_FOUNDING_YEAR}, when the club was founded.`),
  month: optionalInteger(1, 12, "Choose a month, or leave it blank if only the year is known."),
  title: requiredLine("Add a short title for the milestone.", 120),
  // The column is NOT NULL with an empty default, so a blank summary is stored as "".
  summary: optionalBlock(600).transform((value) => value ?? ""),
  sortOrder: integerOr(0, 0, 999, "Enter a whole number from 0 to 999."),
});

export type MilestoneValues = Omit<z.output<typeof milestoneFormSchema>, "id">;

export const MILESTONE_FORM_ITEMS: FormItem[] = [
  { kind: "section", title: "Milestone", description: "Add only milestones the club has confirmed. Nothing here is shown until it is published." },
  { kind: "text", name: "title", label: "Title", required: true, maxLength: 120, placeholder: "First league match" },
  { kind: "text", inputType: "number", name: "year", label: "Year", required: true, min: CLUB_FOUNDING_YEAR, max: LATEST_MILESTONE_YEAR, width: "third" },
  { kind: "select", name: "month", label: "Month", options: MONTH_NAMES.map((label, index) => ({ value: String(index + 1), label })), placeholder: "Not known", width: "third" },
  { kind: "text", inputType: "number", name: "sortOrder", label: "Order within the month", min: 0, max: 999, width: "third", hint: "For two milestones in the same month." },
  { kind: "textarea", name: "summary", label: "What happened", rows: 4, maxLength: 600 },
];
