import { z } from "zod";
import { RESERVED_FIXTURE_SLUGS } from "@/db/schema";
import { subjectIsClubPlayer } from "@/features/fixtures/match-detail";
import { EVENT_LABELS, MATCHDAY_ROLE_LABELS, VENUE_SIDE_LABELS } from "@/features/fixtures/presentation";
import { slugify } from "@/lib/slug";
import { optionsFrom, type FormItem } from "../form-fields";
import {
  checkbox,
  choice,
  clubDateTime,
  optionalBlock,
  optionalId,
  optionalInteger,
  optionalLine,
  requiredId,
  requiredLine,
  slugInput,
  slugProblem,
} from "../form-input";
import type { ImageOption } from "../media-options";

export const FIXTURE_STATUSES = ["scheduled", "live", "completed", "postponed", "cancelled"] as const;
export type FixtureStatusValue = (typeof FIXTURE_STATUSES)[number];

export const FIXTURE_STATUS_LABELS: Readonly<Record<FixtureStatusValue, string>> = {
  scheduled: "Scheduled",
  live: "In progress",
  completed: "Played",
  postponed: "Postponed",
  cancelled: "Cancelled",
};

/** Badge colours for each match status in the admin lists. */
export const FIXTURE_STATUS_TONES: Readonly<Record<FixtureStatusValue, "info" | "warning" | "success" | "neutral" | "danger">> = {
  scheduled: "info",
  live: "warning",
  completed: "success",
  postponed: "neutral",
  cancelled: "danger",
};

export const VENUE_SIDES = ["home", "away", "neutral"] as const;
export const EVENT_KINDS = ["goal", "own_goal", "penalty_goal", "yellow_card", "red_card", "substitution", "note"] as const;
export const MATCHDAY_ROLES = ["starter", "substitute"] as const;
const EVENT_SIDES = ["club", "opponent"] as const;

/** Statuses for a match that has not been played, which therefore has no score. */
const UNPLAYED: readonly FixtureStatusValue[] = ["scheduled", "postponed", "cancelled"];

export type Option = { value: string; label: string };

/** "2027-01-23-accra-ladies": the match page URL. */
export function fixtureSlug(kickoffAt: Date, opponentName: string): string {
  return slugify(`${kickoffAt.toISOString().slice(0, 10)} ${opponentName}`);
}

const SCORE_MESSAGE = "Enter a score from 0 to 99.";

export const fixtureFormSchema = z
  .object({
    id: optionalId,
    opponentName: requiredLine("Add the opponent's name.", 80),
    opponentShortName: optionalLine(30),
    opponentCrestId: optionalId,
    competitionId: optionalId,
    round: optionalLine(60),
    kickoffAt: clubDateTime("Enter the kick-off date and time."),
    kickoffTimeTbc: checkbox,
    venueSide: choice(VENUE_SIDES, "Choose home, away or a neutral venue."),
    venueName: optionalLine(120),
    status: choice(FIXTURE_STATUSES, "Choose the match status."),
    statusNote: optionalLine(200),
    goalsFor: optionalInteger(0, 99, SCORE_MESSAGE),
    goalsAgainst: optionalInteger(0, 99, SCORE_MESSAGE),
    ticketInfo: optionalBlock(500),
    reportArticleId: optionalId,
    slug: slugInput,
  })
  .transform((input) => ({ ...input, slug: input.slug || fixtureSlug(input.kickoffAt, input.opponentName) }))
  .superRefine((input, context) => {
    const problem = slugProblem(input.slug, RESERVED_FIXTURE_SLUGS);
    if (problem) context.addIssue({ code: "custom", path: ["slug"], message: problem });

    const missing = (["goalsFor", "goalsAgainst"] as const).filter((field) => input[field] === null);
    const scored = missing.length < 2;
    if (input.status === "completed") {
      for (const field of missing) context.addIssue({ code: "custom", path: [field], message: "A played match needs its final score." });
    } else if (input.status === "live" && missing.length === 1) {
      context.addIssue({ code: "custom", path: [missing[0]!], message: "Enter both sides' goals, or neither." });
    } else if (UNPLAYED.includes(input.status) && scored) {
      context.addIssue({
        code: "custom",
        path: ["goalsFor"],
        message: `A ${FIXTURE_STATUS_LABELS[input.status].toLowerCase()} match has no score. Clear it, or choose Played or In progress.`,
      });
    }
  });

export type FixtureValues = Omit<z.output<typeof fixtureFormSchema>, "id">;

interface FixtureFormOptions {
  competitions: readonly Option[];
  images: readonly ImageOption[];
  articles: readonly Option[];
}

export function fixtureFormItems({ competitions, images, articles }: FixtureFormOptions): FormItem[] {
  return [
    { kind: "section", title: "Match" },
    { kind: "text", name: "opponentName", label: "Opponent", required: true, maxLength: 80, width: "half", hint: "The club's name as they use it." },
    { kind: "text", name: "opponentShortName", label: "Opponent short name", maxLength: 30, width: "half", hint: "For score cards on small screens." },
    { kind: "select", name: "competitionId", label: "Competition", options: competitions, placeholder: "None (a friendly)", width: "half" },
    { kind: "text", name: "round", label: "Round or matchday", maxLength: 60, width: "half", placeholder: "Matchday 3" },
    { kind: "text", inputType: "datetime-local", name: "kickoffAt", label: "Kick-off", required: true, width: "half", hint: "Club time (GMT)." },
    { kind: "checkbox", name: "kickoffTimeTbc", label: "Kick-off time still to be confirmed", width: "half", hint: "The date shows; the time reads TBC." },
    { kind: "select", name: "venueSide", label: "Home or away", required: true, options: optionsFrom(VENUE_SIDE_LABELS), placeholder: "Choose…", width: "third" },
    { kind: "text", name: "venueName", label: "Venue", maxLength: 120, width: "third", placeholder: "Tuba Astro Turf" },
    { kind: "text", name: "slug", label: "URL slug", maxLength: 80, width: "third", hint: "Left blank, it is made from the date and opponent." },
    { kind: "section", title: "Status and result", description: "Scores are entered only once a match is under way or played." },
    { kind: "select", name: "status", label: "Match status", required: true, options: optionsFrom(FIXTURE_STATUS_LABELS), placeholder: "Choose…", width: "third" },
    { kind: "text", inputType: "number", name: "goalsFor", label: "Golden Queens goals", min: 0, max: 99, width: "third" },
    { kind: "text", inputType: "number", name: "goalsAgainst", label: "Opponent goals", min: 0, max: 99, width: "third" },
    { kind: "text", name: "statusNote", label: "Status note", maxLength: 200, hint: "Shown on the match page, for example why a match was postponed." },
    { kind: "section", title: "Extras" },
    { kind: "image", name: "opponentCrestId", label: "Opponent crest", options: images, placeholder: "No crest", width: "half", hint: "Use a crest only with the other club's permission." },
    { kind: "select", name: "reportArticleId", label: "Match report", options: articles, placeholder: "No report", width: "half", hint: "Linked from the match page once the article is published." },
    { kind: "textarea", name: "ticketInfo", label: "Tickets and entry", rows: 3, maxLength: 500, hint: "Only details the club has confirmed." },
  ];
}

/* ---------- Matchday squad ---------- */

export const squadMemberSchema = z.object({
  fixtureId: requiredId("This match could not be found. Reload the page and try again."),
  playerId: requiredId("Choose a player."),
  role: choice(MATCHDAY_ROLES, "Choose starting line-up or substitutes."),
  shirtNumber: optionalInteger(1, 99, "Shirt numbers run from 1 to 99."),
  isCaptain: checkbox,
});

export type SquadMemberValues = Omit<z.output<typeof squadMemberSchema>, "fixtureId">;

export function squadMemberItems(players: readonly Option[]): FormItem[] {
  return [
    { kind: "select", name: "playerId", label: "Player", required: true, options: players, placeholder: "Choose a player…", width: "half" },
    { kind: "select", name: "role", label: "Role", required: true, options: optionsFrom(MATCHDAY_ROLE_LABELS), placeholder: "Choose…", width: "half" },
    { kind: "text", inputType: "number", name: "shirtNumber", label: "Shirt number", min: 1, max: 99, width: "half", hint: "Only if it differs from her usual number." },
    { kind: "checkbox", name: "isCaptain", label: "Captain", width: "half" },
  ];
}

/* ---------- Match events ---------- */

/** Events that may link a second Golden Queens player: the assist for a goal, or the player replaced. */
const PAIRED_KINDS: readonly string[] = ["goal", "substitution"];

export const eventFormSchema = z
  .object({
    fixtureId: requiredId("This match could not be found. Reload the page and try again."),
    kind: choice(EVENT_KINDS, "Choose what happened."),
    minute: optionalInteger(0, 130, "Enter the minute, from 0 to 130."),
    addedTime: optionalInteger(0, 30, "Enter added time in minutes, from 0 to 30."),
    side: choice(EVENT_SIDES, "Choose which side it was for."),
    playerId: optionalId,
    relatedPlayerId: optionalId,
    subjectName: optionalLine(80),
    note: optionalLine(200),
  })
  .superRefine((event, context) => {
    const issue = (path: string, message: string) => context.addIssue({ code: "custom", path: [path], message });
    const forGoldenQueens = event.side === "club";
    const clubSubject = subjectIsClubPlayer(event.kind, forGoldenQueens);

    if (event.addedTime !== null && event.minute === null) issue("minute", "Enter the minute the added time belongs to.");
    if (event.kind === "note" && !event.note) issue("note", "Write the note.");
    if (clubSubject && event.subjectName) {
      issue("subjectName", "Golden Queens players are named by choosing their profile, so a name shows only while her profile is public.");
    }
    if (!clubSubject && event.playerId) issue("playerId", "This is an opponent's event: type the opponent player's name instead, or leave it blank.");
    if (event.relatedPlayerId) {
      if (!forGoldenQueens || !PAIRED_KINDS.includes(event.kind)) {
        issue("relatedPlayerId", "Only a Golden Queens goal (the assist) or substitution (the player replaced) names a second player.");
      } else if (event.relatedPlayerId === event.playerId) {
        issue("relatedPlayerId", "Choose a different player from the first one.");
      }
    }
  })
  .transform(({ side, ...event }) => ({ ...event, forGoldenQueens: side === "club" }));

export type EventValues = Omit<z.output<typeof eventFormSchema>, "fixtureId">;

export function eventFormItems(players: readonly Option[]): FormItem[] {
  return [
    { kind: "select", name: "kind", label: "What happened", required: true, options: optionsFrom(EVENT_LABELS), placeholder: "Choose…", width: "third" },
    { kind: "text", inputType: "number", name: "minute", label: "Minute", min: 0, max: 130, width: "third" },
    { kind: "text", inputType: "number", name: "addedTime", label: "Added time", min: 0, max: 30, width: "third", hint: "The 2 in 45+2." },
    {
      kind: "select",
      name: "side",
      label: "For",
      required: true,
      options: [
        { value: "club", label: "Golden Queens" },
        { value: "opponent", label: "Opponent" },
      ],
      placeholder: "Choose…",
      width: "third",
      hint: "The team a goal counts for (an own goal counts for the other side), or the team of the player booked or substituted.",
    },
    { kind: "select", name: "playerId", label: "Golden Queens player", options: players, placeholder: "None", width: "third", hint: "The scorer, or the player booked or brought on." },
    { kind: "select", name: "relatedPlayerId", label: "Second player", options: players, placeholder: "None", width: "third", hint: "The assist, or the player replaced." },
    { kind: "text", name: "subjectName", label: "Opponent player", maxLength: 80, width: "half", hint: "For an opponent's goal, card or substitution, if known." },
    { kind: "text", name: "note", label: "Note", maxLength: 200, width: "half", placeholder: "Header from a corner" },
  ];
}
