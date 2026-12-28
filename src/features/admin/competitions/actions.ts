"use server";

import { CACHE_TAGS } from "@/lib/cache-tags";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, NOT_FOUND_MESSAGE, type ActionResult } from "../action-result";
import { statusAuditAction, statusChangeSchema } from "../content-status";
import { parseForm, recordId } from "../form-input";
import { runAdminAction } from "../run-action";
import {
  deleteCompetition as deleteCompetitionRow,
  deleteStanding as deleteStandingRow,
  getCompetition,
  getStanding,
  insertCompetition,
  insertStanding,
  listStandings,
  setStandingsStatus,
  updateCompetition,
  updateStanding,
} from "./repository";
import { competitionFormSchema, standingFormSchema, tablePublishProblem } from "./schema";

/*
 * Competitions name fixtures on the public site at once (there is no draft
 * state for a competition itself), so every change refreshes the fixtures
 * cache. The table has its own draft and published states.
 */

export async function saveCompetition(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(competitionFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, ...values } = parsed.data;

    if (!id) {
      const created = await context.db.transaction(async (tx) => {
        const row = await insertCompetition(tx, values);
        await context.audit({ action: "competition.create", entityType: "competition", entityId: row.id, summary: `Added ${row.name}` }, tx);
        return row;
      });
      return actionOk("Competition added.", `/admin/competitions/${created.id}`);
    }

    const existing = await getCompetition(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    if (existing.standingsStatus === "published" && !values.standingsAsOf) {
      return actionFail(CHECK_FIELDS_MESSAGE, { standingsAsOf: "A published table needs the date it was correct on. Unpublish the table first to clear it." });
    }

    await context.db.transaction(async (tx) => {
      await updateCompetition(tx, id, values);
      await context.audit({ action: "competition.update", entityType: "competition", entityId: id, summary: `Edited ${values.name}` }, tx);
    });
    context.refresh(CACHE_TAGS.fixtures);
    return actionOk("Changes saved.");
  });
}

export async function changeTableStatus(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(statusChangeSchema, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);
    const { id, status } = parsed.data;

    const existing = await getCompetition(context.db, id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    if (existing.standingsStatus === status) return actionOk("Nothing to change.");
    if (status === "published") {
      const problem = tablePublishProblem(existing, (await listStandings(context.db, id)).length);
      if (problem) return actionFail(problem);
    }

    await context.db.transaction(async (tx) => {
      await setStandingsStatus(tx, id, status);
      await context.audit(
        {
          action: statusAuditAction("competition_table", existing.standingsStatus, status),
          entityType: "competition",
          entityId: id,
          summary: `${existing.name} table: ${existing.standingsStatus} to ${status}`,
        },
        tx,
      );
    });
    context.refresh(CACHE_TAGS.fixtures);
    if (status === "published") return actionOk("Table published. It now shows on the tables page.");
    return actionOk(status === "archived" ? "Table archived. It is no longer shown on the site." : "Table moved to drafts. It is no longer shown on the site.");
  });
}

export async function deleteCompetition(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const deleted = await context.db.transaction(async (tx) => {
      const row = await deleteCompetitionRow(tx, parsed.data.id);
      if (row) await context.audit({ action: "competition.delete", entityType: "competition", entityId: row.id, summary: `Deleted ${row.name} and its table` }, tx);
      return row;
    });
    if (!deleted) return actionFail(NOT_FOUND_MESSAGE);
    context.refresh(CACHE_TAGS.fixtures);
    return actionOk("Competition deleted.", "/admin/competitions");
  });
}

/* ---------- Table rows ---------- */

export async function saveStanding(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(standingFormSchema, formData);
    if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);
    const { id, competitionId, ...values } = parsed.data;

    const competition = await getCompetition(context.db, competitionId);
    if (!competition) return actionFail(NOT_FOUND_MESSAGE);

    if (!id) {
      await context.db.transaction(async (tx) => {
        const row = await insertStanding(tx, competitionId, values);
        await context.audit({ action: "standing.create", entityType: "competition", entityId: competitionId, summary: `${competition.name}: added ${row.teamName} in position ${row.position}` }, tx);
      });
    } else {
      const updated = await context.db.transaction(async (tx) => {
        const row = await updateStanding(tx, id, competitionId, values);
        if (row) await context.audit({ action: "standing.update", entityType: "competition", entityId: competitionId, summary: `${competition.name}: edited ${row.teamName}` }, tx);
        return row;
      });
      if (!updated) return actionFail(NOT_FOUND_MESSAGE);
    }

    if (competition.standingsStatus === "published") context.refresh(CACHE_TAGS.fixtures);
    const live = competition.standingsStatus === "published" ? " The published table shows it now." : "";
    return actionOk(id ? `Row saved.${live}` : `Row added.${live}`, id ? `/admin/competitions/${competitionId}` : undefined);
  });
}

export async function deleteStanding(formData: FormData): Promise<ActionResult> {
  return runAdminAction("fixtures:manage", async (context) => {
    const parsed = parseForm(recordId, formData);
    if (!parsed.ok) return actionFail(NOT_FOUND_MESSAGE);

    const existing = await getStanding(context.db, parsed.data.id);
    if (!existing) return actionFail(NOT_FOUND_MESSAGE);
    const competition = await getCompetition(context.db, existing.competitionId);
    if (competition?.standingsStatus === "published" && (await listStandings(context.db, existing.competitionId)).length === 1) {
      return actionFail("This is the last row of a published table. Unpublish the table before removing it.");
    }

    await context.db.transaction(async (tx) => {
      await deleteStandingRow(tx, existing.id);
      await context.audit({ action: "standing.delete", entityType: "competition", entityId: existing.competitionId, summary: `Removed ${existing.teamName} from the table` }, tx);
    });
    if (competition?.standingsStatus === "published") context.refresh(CACHE_TAGS.fixtures);
    return actionOk("Row removed.", `/admin/competitions/${existing.competitionId}`);
  });
}
