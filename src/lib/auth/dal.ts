import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSiteUrl } from "@/config/site";
import { getDb, isDatabaseConfigured, type Database } from "@/db/client";
import { getServerEnv } from "@/lib/env";
import { getClientIp } from "@/lib/security/form-guard";
import { can, type Permission } from "./permissions";
import { validateSessionToken, type ValidSession } from "./session-store";

/*
 * The data access layer for admin authentication. Every admin page calls
 * requireAdmin or requirePagePermission, and every admin server action goes
 * through runAdminAction, which calls getAdminSession itself: layouts do not
 * re-run on client navigation, so a check in a layout alone is never enough.
 */

export const LOGIN_PATH = "/admin/login";
export const ACCOUNT_PATH = "/admin/account";

/**
 * __Host- cookies must be Secure, host-only and on path "/", so they cannot be set by a subdomain or over http.
 * Vercel serves every deployment over https, so a missing or http site URL there must not weaken the cookie.
 */
function isSecureSite(): boolean {
  return getSiteUrl().protocol === "https:" || Boolean(process.env.VERCEL);
}

export function sessionCookieName(): string {
  return isSecureSite() ? "__Host-gq-admin" : "gq-admin";
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set(sessionCookieName(), token, {
    httpOnly: true,
    secure: isSecureSite(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    priority: "high",
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete({ name: sessionCookieName(), path: "/", secure: isSecureSite(), httpOnly: true, sameSite: "lax" });
}

export interface AdminContext {
  db: Database;
  secret: string;
  clientIp: string | null;
  userAgent: string | null;
}

/** What admin sign-in and actions need from the running server, or null when the database or AUTH_SECRET is missing. */
export async function resolveAdminContext(): Promise<AdminContext | null> {
  if (!isDatabaseConfigured()) return null;
  const secret = getServerEnv().AUTH_SECRET;
  if (!secret) return null;
  const requestHeaders = await headers();
  return {
    db: getDb(),
    secret,
    clientIp: getClientIp(requestHeaders),
    userAgent: requestHeaders.get("user-agent"),
  };
}

/**
 * The signed-in admin for this request, read once per render. With partial
 * prefetching, cookies() can resolve during a prefetch prerender; io() keeps
 * the clock read, and everything a page renders after it, out of that prerender.
 */
export const getAdminSession = cache(async (): Promise<ValidSession | null> => {
  if (!isDatabaseConfigured()) return null;
  const token = (await cookies()).get(sessionCookieName())?.value;
  if (!token) return null;
  await io();
  return validateSessionToken(getDb(), token, new Date());
});

/**
 * The signed-in admin, or a redirect to sign in. An account created with a
 * one-time password is held on the account page until it sets its own.
 */
export async function requireAdmin(options: { allowPendingPassword?: boolean } = {}): Promise<ValidSession> {
  const session = await getAdminSession();
  if (!session) redirect(LOGIN_PATH);
  if (session.user.mustChangePassword && !options.allowPendingPassword) redirect(ACCOUNT_PATH);
  return session;
}

export interface PageAccess {
  session: ValidSession;
  allowed: boolean;
}

/** For pages: the session and whether its role holds the permission. Pages render an access notice when it does not. */
export async function requirePagePermission(permission: Permission): Promise<PageAccess> {
  const session = await requireAdmin();
  return { session, allowed: can(session.user.role, permission) };
}
