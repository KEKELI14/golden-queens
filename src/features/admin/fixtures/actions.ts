"use server";

import type { Fixture } from "@/db/schema";
import { EVENT_LABELS, formatMinute } from "@/features/fixtures/presentation";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { statusAuditAction, statusChangeMessage, statusChangeSchema } from "../content-status";
import { parseForm, recordId } from "../form-input";
import { runAdminAction, type AdminActionContext } from "../run-action";
import {
  deleteEvent,
  deleteFixture as deleteFixtureRow,
  deleteSquadMember,
  getFixture,
  getSquadMember,
  insertEvent,
  insertFixture,
  insertSquadMember,
  playersFitMatch,
  setFixturePublishStatus,
  setSquadCaptain,
  updateFixture,
} from "./repository";
import { eventFormSchema, FIXTURE_STATUS_LABELS, fixtureFormSchema, squadMemberSchema, type FixtureValues } from "./schema";

const WRONG_PLAYER_MESSAGE = "Choose players from the list for this match.";

/** "Golden Queens 2-1 Accra Ladies", or the status for a match without a result. */
function resultSummary(values: Pick<FixtureValues, "status" | "goalsFor" | "goalsAgainst" | "opponentName">): string {
  if (values.goalsFor !== null && values.goalsAgainst !== null) {
    const score = `Golden Queens ${values.goalsFor}-${values.goalsAgainst} ${values.opponentName}`;
    return values.status === "completed" ? `Result: ${score}` : `In progress: ${score}`;
  }
  return `Marked ${FIXTURE_STATUS_LABELS[values.status].toLowerCase()}`;
}

function resultChanged(before: Fixture, after: FixtureValues): boolean {
  return before.status !== after.status || before.goalsFor !== after.goalsFor || before.goalsAgainst !== after.goalsAgainst;
}

/** Public match pages change only while the fixture itself is published. */
function refreshIfLive(context: AdminActionContext, fixture: Pick<Fixture, "publishStatus">): void {
  if (fixture.publishStatus === "published") context.refresh(CACHE_TAGS.fixtures);
}

export async function saveFixture(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(fixtureFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, ...values } = parsed.data;

    if (!id) {
      const created = await context.db.transaction(async (tx) => {
        const row = await insertFixture(tx, values);
        await context.audit({ action: "fixture.create", entityType: "fixture", entityId: row.id, summary: `Added the match against ${row.opponentName} as a draft` }, tx);
        return row;
      });
      return actionOk("Fixture saved as a draft. Publish it to show it on the site.", `/admin/fixtures/${created.id}`);
    }

    const existing = await getFixture(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);

    await context.db.transaction(async (tx) => {
      await updateFixture(tx, id, values);
      await context.audit({ action: "fixture.update", entityType: "fixture", entityId: id, summary: `Edited the match against ${values.opponentName}` }, tx);
      if (resultChanged(existing, values)) {
        await context.audit({ action: "fixture.result", entityType: "fixture", entityId: id, summary: resultSummary(values) }, tx);
      }
    });
    refreshIfLive(context, existing);
    return actionOk(existing.publishStatus === "published" ? "Changes saved and live on the site." : "Changes saved.");
  });
}

export async function changeFixtureStatus(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(statusChangeSchema, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);
    const { id, status } = parsed.data;

    const existing = await getFixture(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    if (existing.publishStatus === status) return actionOk("Nothing to change.");

    await context.db.transaction(async (tx) => {
      await setFixturePublishStatus(tx, id, status);
      await context.audit(
        {
          action: statusAuditAction("fixture", existing.publishStatus, status),
          entityType: "fixture",
          entityId: id,
          summary: `Match against ${existing.opponentName}: ${existing.publishStatus} to ${status}`,
        },
        tx,
      );
    });
    context.refresh(CACHE_TAGS.fixtures);
    return actionOk(statusChangeMessage("Fixture", status, null, context.now));
  });
}

export async function deleteFixture(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const deleted = await context.db.transaction(async (tx) => {
      const row = await deleteFixtureRow(tx, parsed.data.id);
      if (row) {
        await context.audit({ action: "fixture.delete", entityType: "fixture", entityId: row.id, summary: `Deleted the match against ${row.opponentName}, with its squad and events` }, tx);
      }
      return row;
    });
    if (!deleted) return actionFail(NOT_FOUND_MESSAGE);
    refreshIfLive(context, deleted);
    return actionOk("Fixture deleted.", "/admin/fixtures");
  });
}

/* ---------- Matchday squad ---------- */

export async function addSquadMember(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(squadMemberSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { fixtureId, ...values } = parsed.data;

    const fixture = await getFixture(context.db, fixtureId);
    if (!fixture) return actionFail(NOT_FOUND_MESSAGE);
    if (!(await playersFitMatch(context.db, fixture, [values.playerId]))) return actionFail(CHECK_FIELDS_MESSAGE, { playerId: WRONG_PLAYER_MESSAGE });

    await context.db.transaction(async (tx) => {
      const row = await insertSquadMember(tx, fixtureId, values);
      await context.audit({ action: "fixture.squad_add", entityType: "fixture", entityId: fixtureId, summary: `Added a player to the squad (${row.role})` }, tx);
    });
    refreshIfLive(context, fixture);
    return actionOk("Added to the matchday squad.");
  });
}

export async function makeSquadCaptain(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const member = await getSquadMember(context.db, parsed.data.id);
    const fixture = member ? await getFixture(context.db, member.fixtureId) : null;
    if (!member || !fixture) return actionFail(NOT_FOUND_MESSAGE);

    await context.db.transaction(async (tx) => {
      await setSquadCaptain(tx, member);
      await context.audit({ action: "fixture.squad_captain", entityType: "fixture", entityId: fixture.id, summary: "Changed the match captain" }, tx);
    });
    refreshIfLive(context, fixture);
    return actionOk("Captain changed.");
  });
}

export async function removeSquadMember(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const removed = await context.db.transaction(async (tx) => {
      const row = await deleteSquadMember(tx, parsed.data.id);
      if (row) await context.audit({ action: "fixture.squad_remove", entityType: "fixture", entityId: row.fixtureId, summary: "Removed a player from the squad" }, tx);
      return row;
    });
    if (!removed) return actionFail(NOT_FOUND_MESSAGE);
    const fixture = await getFixture(context.db, removed.fixtureId);
    if (fixture) refreshIfLive(context, fixture);
    return actionOk("Removed from the matchday squad.");
  });
}

/* ---------- Match events ---------- */

export async function addMatchEvent(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(eventFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { fixtureId, ...values } = parsed.data;

    const fixture = await getFixture(context.db, fixtureId);
    if (!fixture) return actionFail(NOT_FOUND_MESSAGE);
    if (!(await playersFitMatch(context.db, fixture, [values.playerId, values.relatedPlayerId]))) {
      return actionFail(CHECK_FIELDS_MESSAGE, { playerId: WRONG_PLAYER_MESSAGE });
    }

    const label = [EVENT_LABELS[values.kind], formatMinute(values.minute, values.addedTime)].filter(Boolean).join(" ");
    await context.db.transaction(async (tx) => {
      await insertEvent(tx, fixtureId, values);
      await context.audit({ action: "fixture.event_add", entityType: "fixture", entityId: fixtureId, summary: `Recorded: ${label}` }, tx);
    });
    refreshIfLive(context, fixture);
    return actionOk(`${label} recorded.`);
  });
}

export async function removeMatchEvent(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const removed = await context.db.transaction(async (tx) => {
      const row = await deleteEvent(tx, parsed.data.id);
      if (row) await context.audit({ action: "fixture.event_remove", entityType: "fixture", entityId: row.fixtureId, summary: `Removed: ${EVENT_LABELS[row.kind]}` }, tx);
      return row;
    });
    if (!removed) return actionFail(NOT_FOUND_MESSAGE);
    const fixture = await getFixture(context.db, removed.fixtureId);
    if (fixture) refreshIfLive(context, fixture);
    return actionOk("Event removed.");
  });
}
