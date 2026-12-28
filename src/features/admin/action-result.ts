import type { FieldErrors } from "./form-input";

/**
 * What every admin server action returns. The client shows `message` as a
 * toast, marks `fieldErrors` on the form, and follows `redirectTo`.
 */
export type ActionResult =
  | { ok: true; message: string; redirectTo?: string; reveal?: Reveal }
  | { ok: false; message: string; fieldErrors?: FieldErrors };

/**
 * A value shown to the administrator exactly once, such as a new account's
 * one-time password. The client keeps it on screen until dismissed (and only
 * then follows `redirectTo`); the server never stores it in readable form.
 */
export interface Reveal {
  title: string;
  value: string;
  note: string;
}

export function actionOk(message: string, redirectTo?: string): ActionResult {
  return redirectTo ? { ok: true, message, redirectTo } : { ok: true, message };
}

export function actionOkWithReveal(message: string, reveal: Reveal, redirectTo?: string): ActionResult {
  return redirectTo ? { ok: true, message, reveal, redirectTo } : { ok: true, message, reveal };
}

export function actionFail(message: string, fieldErrors?: FieldErrors): ActionResult {
  return fieldErrors ? { ok: false, message, fieldErrors } : { ok: false, message };
}

export const CHECK_FIELDS_MESSAGE = "Nothing was saved. Check the highlighted fields.";
export const NOT_FOUND_MESSAGE = "That item no longer exists. It may have been deleted in another tab.";
