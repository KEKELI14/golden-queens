import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { users } from "@/db/schema";
import { recordAudit } from "@/lib/audit/audit";
import { hashIdentifier, hashIp } from "@/lib/security/crypto";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { PASSWORD_MAX_LENGTH, verifyAgainstDummy, verifyPassword } from "./password";
import { createSession, purgeExpiredSessions, type AdminIdentity } from "./session-store";

/*
 * Admin sign-in. Every refusal looks the same to the person signing in
 * ("invalid"), whether the email is unknown, the account inactive or paused,
 * or the password wrong, so the form cannot be used to discover accounts.
 * Only rate limiting is reported separately.
 */

const MINUTE_MS = 60_000;

export const LOGIN_POLICY = {
  maxFailures: 5,
  lockMs: 15 * MINUTE_MS,
  perIp: { action: "admin-login-ip", limit: 20, windowMs: 15 * MINUTE_MS },
  perAccount: { action: "admin-login-account", limit: 10, windowMs: 15 * MINUTE_MS },
} as const;

export const loginInputSchema = z.object({
  email: z.string().trim().toLowerCase().min(3, "Enter your email address.").max(254, "Enter your email address."),
  password: z.string().min(1, "Enter your password.").max(PASSWORD_MAX_LENGTH, "Enter your password."),
});

export type LoginInput = z.infer<typeof loginInputSchema>;

export type LoginOutcome =
  | { ok: true; token: string; expiresAt: Date; user: AdminIdentity }
  | { ok: false; reason: "invalid" | "throttled" };

export interface LoginContext {
  db: Database;
  secret: string;
  clientIp: string | null;
  userAgent: string | null;
  now?: Date;
}

const INVALID: LoginOutcome = { ok: false, reason: "invalid" };

async function isThrottled(context: LoginContext, email: string, ipHash: string, now: Date): Promise<boolean> {
  const perIp = await consumeRateLimit(context.db, LOGIN_POLICY.perIp, ipHash, now);
  if (!perIp.allowed) return true;
  const perAccount = await consumeRateLimit(context.db, LOGIN_POLICY.perAccount, hashIdentifier(context.secret, email), now);
  return !perAccount.allowed;
}

/** Counts a failure atomically; the fifth in a row pauses the account. Returns true when this failure paused it. */
async function recordFailure(db: Database, userId: string, now: Date): Promise<boolean> {
  const lockUntil = new Date(now.getTime() + LOGIN_POLICY.lockMs).toISOString();
  const reachesLimit = sql`${users.failedLoginCount} + 1 >= ${LOGIN_POLICY.maxFailures}`;
  const [row] = await db
    .update(users)
    .set({
      failedLoginCount: sql`CASE WHEN ${reachesLimit} THEN 0 ELSE ${users.failedLoginCount} + 1 END`,
      lockedUntil: sql`CASE WHEN ${reachesLimit} THEN ${lockUntil}::timestamptz ELSE ${users.lockedUntil} END`,
    })
    .where(eq(users.id, userId))
    .returning({ lockedUntil: users.lockedUntil });
  return Boolean(row?.lockedUntil && row.lockedUntil > now);
}

export async function attemptLogin(context: LoginContext, input: LoginInput): Promise<LoginOutcome> {
  const { db } = context;
  const now = context.now ?? new Date();
  const ipHash = context.clientIp ? hashIp(context.secret, context.clientIp, now) : "unknown";

  if (await isThrottled(context, input.email, ipHash, now)) return { ok: false, reason: "throttled" };

  const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);

  if (!user || !user.isActive) {
    await verifyAgainstDummy(input.password);
    await recordAudit(db, {
      actor: null,
      action: "auth.login_failed",
      entityType: "user",
      entityId: user?.id ?? null,
      summary: user ? "Sign-in refused: the account is deactivated" : "Sign-in refused: no account with that email",
      ipHash,
    });
    return INVALID;
  }

  if (user.lockedUntil && user.lockedUntil > now) {
    await verifyAgainstDummy(input.password);
    await recordAudit(db, {
      actor: null,
      action: "auth.login_failed",
      entityType: "user",
      entityId: user.id,
      summary: "Sign-in refused: the account is paused after repeated failures",
      ipHash,
    });
    return INVALID;
  }

  if (!(await verifyPassword(input.password, user.passwordHash))) {
    const locked = await recordFailure(db, user.id, now);
    await recordAudit(db, {
      actor: null,
      action: locked ? "auth.account_locked" : "auth.login_failed",
      entityType: "user",
      entityId: user.id,
      summary: locked ? "Wrong password: account paused for 15 minutes" : "Sign-in refused: wrong password",
      ipHash,
    });
    return INVALID;
  }

  await db.update(users).set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: now }).where(eq(users.id, user.id));
  const session = await createSession(db, user.id, { now, userAgent: context.userAgent });
  await recordAudit(db, {
    actor: { id: user.id, email: user.email },
    action: "auth.login",
    entityType: "session",
    summary: "Signed in",
    ipHash,
  });
  // Sign-in is rare, so it is a cheap moment to clear sessions that ended long ago.
  await purgeExpiredSessions(db, now);

  return {
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, mustChangePassword: user.mustChangePassword },
  };
}
