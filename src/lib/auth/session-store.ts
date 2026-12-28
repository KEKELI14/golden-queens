import { and, eq, lte, ne, or } from "drizzle-orm";
import type { Database } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { createToken, hashToken } from "@/lib/security/crypto";
import type { Role } from "./permissions";

/*
 * Server-side admin sessions. The cookie holds a random 256-bit token; the
 * database keeps only its SHA-256, so a leaked row cannot be replayed. A
 * session ends at a fixed lifetime, after a stretch of inactivity, on sign
 * out, or as soon as its account is deactivated.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const SESSION_POLICY = {
  absoluteMs: 12 * HOUR_MS,
  idleMs: 4 * HOUR_MS,
  /** lastSeenAt is written at most this often, not on every request. */
  touchIntervalMs: 5 * MINUTE_MS,
} as const;

const MAX_TOKEN_LENGTH = 128;
const MAX_USER_AGENT_LENGTH = 200;

export interface AdminIdentity {
  id: string;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
}

export interface ValidSession {
  sessionId: string;
  expiresAt: Date;
  user: AdminIdentity;
}

export interface NewSession {
  token: string;
  sessionId: string;
  expiresAt: Date;
}

export async function createSession(
  db: Database,
  userId: string,
  options: { now: Date; userAgent?: string | null },
): Promise<NewSession> {
  const token = createToken();
  const sessionId = hashToken(token);
  const expiresAt = new Date(options.now.getTime() + SESSION_POLICY.absoluteMs);
  await db.insert(sessions).values({
    id: sessionId,
    userId,
    expiresAt,
    lastSeenAt: options.now,
    createdAt: options.now,
    userAgent: options.userAgent?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
  });
  return { token, sessionId, expiresAt };
}

/** The signed-in admin for a cookie token, or null when the session is missing, expired, idle or its account inactive. */
export async function validateSessionToken(db: Database, token: string | undefined, now: Date): Promise<ValidSession | null> {
  if (!token || token.length > MAX_TOKEN_LENGTH) return null;
  const sessionId = hashToken(token);

  const [row] = await db
    .select({
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      isActive: users.isActive,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  if (!row) return null;

  const idleSince = now.getTime() - row.lastSeenAt.getTime();
  if (row.expiresAt <= now || idleSince >= SESSION_POLICY.idleMs || !row.isActive) {
    await db.delete(sessions).where(eq(sessions.id, sessionId));
    return null;
  }

  if (idleSince >= SESSION_POLICY.touchIntervalMs) {
    await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, sessionId));
  }

  return {
    sessionId,
    expiresAt: row.expiresAt,
    user: { id: row.id, email: row.email, name: row.name, role: row.role, mustChangePassword: row.mustChangePassword },
  };
}

export async function revokeSession(db: Database, sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

/** Signs an account out everywhere, optionally keeping the session making the change. */
export async function revokeUserSessions(db: Database, userId: string, keepSessionId?: string): Promise<void> {
  const condition = keepSessionId ? and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)) : eq(sessions.userId, userId);
  await db.delete(sessions).where(condition);
}

export async function purgeExpiredSessions(db: Database, now: Date): Promise<void> {
  const idleCutoff = new Date(now.getTime() - SESSION_POLICY.idleMs);
  await db.delete(sessions).where(or(lte(sessions.expiresAt, now), lte(sessions.lastSeenAt, idleCutoff)));
}
