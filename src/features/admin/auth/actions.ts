"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { users } from "@/db/schema";
import { describeDbError } from "@/db/errors";
import { recordAudit } from "@/lib/audit/audit";
import {
  clearSessionCookie,
  getAdminSession,
  LOGIN_PATH,
  resolveAdminContext,
  setSessionCookie,
} from "@/lib/auth/dal";
import { attemptLogin, loginInputSchema } from "@/lib/auth/login";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { revokeSession, revokeUserSessions } from "@/lib/auth/session-store";
import { hashIp } from "@/lib/security/crypto";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { actionFail, actionOk, CHECK_FIELDS_MESSAGE, type ActionResult } from "../action-result";
import { parseForm } from "../form-input";
import { runAdminAction } from "../run-action";
import { changePasswordSchema, SIGN_IN_MESSAGES, type SignInState } from "./schema";

const PASSWORD_CHANGE_LIMIT = { action: "admin-password-change", limit: 10, windowMs: 15 * 60_000 } as const;

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const rawEmail = formData.get("email");
  const email = typeof rawEmail === "string" ? rawEmail.trim().slice(0, 254) : "";
  const parsed = loginInputSchema.safeParse({ email: rawEmail, password: formData.get("password") });
  if (!parsed.success) return { error: SIGN_IN_MESSAGES.missing, email };

  const context = await resolveAdminContext();
  if (!context) return { error: SIGN_IN_MESSAGES.unavailable, email };

  let destination: string;
  try {
    const outcome = await attemptLogin(context, parsed.data);
    if (!outcome.ok) return { error: SIGN_IN_MESSAGES[outcome.reason], email: parsed.data.email };
    await setSessionCookie(outcome.token, outcome.expiresAt);
    destination = outcome.user.mustChangePassword ? "/admin/account" : "/admin";
  } catch (error) {
    console.error("[admin] sign-in failed", describeDbError(error));
    return { error: SIGN_IN_MESSAGES.failed, email };
  }
  redirect(destination);
}

export async function signOut(): Promise<void> {
  const context = await resolveAdminContext();
  const session = await getAdminSession();
  if (context && session) {
    try {
      await revokeSession(context.db, session.sessionId);
      await recordAudit(context.db, {
        actor: { id: session.user.id, email: session.user.email },
        action: "auth.logout",
        entityType: "session",
        summary: "Signed out",
        ipHash: context.clientIp ? hashIp(context.secret, context.clientIp, new Date()) : null,
      });
    } catch (error) {
      // The cookie is cleared regardless, and the session row expires on its own.
      console.error("[admin] sign-out cleanup failed", describeDbError(error));
    }
  }
  await clearSessionCookie();
  redirect(LOGIN_PATH);
}

export async function changePassword(formData: FormData): Promise<ActionResult> {
  return runAdminAction(
    null,
    async ({ db, session, now, audit }) => {
      const parsed = parseForm(changePasswordSchema, formData);
      if (!parsed.ok) return actionFail(CHECK_FIELDS_MESSAGE, parsed.fieldErrors);

      const limit = await consumeRateLimit(db, PASSWORD_CHANGE_LIMIT, session.user.id, now);
      if (!limit.allowed) return actionFail("Too many attempts. Wait 15 minutes, then try again.");

      const [account] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, session.user.id));
      if (!account || !(await verifyPassword(parsed.data.currentPassword, account.passwordHash))) {
        await audit({ action: "user.password_change_failed", entityType: "user", entityId: session.user.id, summary: "Wrong current password" });
        return actionFail(CHECK_FIELDS_MESSAGE, { currentPassword: "That is not your current password." });
      }

      const passwordHash = await hashPassword(parsed.data.newPassword);
      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ passwordHash, mustChangePassword: false, passwordChangedAt: now, failedLoginCount: 0, lockedUntil: null })
          .where(eq(users.id, session.user.id));
        await revokeUserSessions(tx, session.user.id, session.sessionId);
        await audit(
          { action: "user.password_changed", entityType: "user", entityId: session.user.id, summary: "Changed own password; other sessions signed out" },
          tx,
        );
      });

      return actionOk(
        "Password changed. Any other devices signed in to this account have been signed out.",
        session.user.mustChangePassword ? "/admin" : undefined,
      );
    },
    { allowPendingPassword: true },
  );
}
