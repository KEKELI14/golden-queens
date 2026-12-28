/**
 * Creates an admin account, or resets one, with a one-time password printed
 * once to this terminal. The admin must replace it at first sign-in. There
 * are no default credentials anywhere in the codebase.
 *
 * Usage:
 *   npm run admin:create -- --email you@example.org --name "Your Name" [--role super_admin|content_admin|editor]
 *   npm run admin:create -- --email you@example.org --reset
 *
 * To create the first admin on a deployed site, run it from your own machine
 * with DATABASE_URL set (in the shell) to that site's database.
 */
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { z } from "zod";
import { auditLogs, sessions, users } from "../src/db/schema";
import { generateTemporaryPassword, hashPassword } from "../src/lib/auth/password";
import { isRole, ROLE_LABELS, type Role } from "../src/lib/auth/permissions";
import { parseServerEnv, pickRequired } from "../src/lib/env-schema";
import { loadLocalEnv } from "./load-env";

const argsSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("--email must be an email address")),
  name: z.string().trim().min(1).max(80).optional(),
  role: z.string().refine(isRole, "--role must be super_admin, content_admin or editor"),
  reset: z.boolean(),
});

function readArgs() {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      name: { type: "string" },
      role: { type: "string", default: "super_admin" },
      reset: { type: "boolean", default: false },
    },
    strict: true,
  });
  const parsed = argsSchema.safeParse(values);
  if (!parsed.success) throw new Error(parsed.error.issues.map((issue) => issue.message).join("; "));
  if (!parsed.data.reset && !parsed.data.name) throw new Error('--name is required when creating an account, e.g. --name "Ama Mensah"');
  return { ...parsed.data, role: parsed.data.role as Role };
}

async function main(): Promise<void> {
  const args = readArgs();
  loadLocalEnv();
  const env = parseServerEnv(process.env);
  const connectionString = pickRequired(env, "DATABASE_URL", "creating an admin account");

  const pool = new Pool({ connectionString, max: 1 });
  try {
    const db = drizzle({ client: pool });
    const password = generateTemporaryPassword();
    const passwordHash = await hashPassword(password);
    const [existing] = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.email, args.email));

    if (args.reset) {
      if (!existing) throw new Error(`No account uses ${args.email}.`);
      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ passwordHash, mustChangePassword: true, isActive: true, failedLoginCount: 0, lockedUntil: null })
          .where(eq(users.id, existing.id));
        await tx.delete(sessions).where(eq(sessions.userId, existing.id));
        await tx.insert(auditLogs).values({
          action: "user.password_reset",
          entityType: "user",
          entityId: existing.id,
          summary: "Password reset from the command line; all sessions signed out",
        });
      });
      console.log(`✓ Reset ${args.email} (${ROLE_LABELS[existing.role]}).`);
    } else {
      if (existing) throw new Error(`${args.email} already has an account. Use --reset to give it a new one-time password.`);
      await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(users)
          .values({ email: args.email, name: args.name!, role: args.role, passwordHash, mustChangePassword: true })
          .returning({ id: users.id });
        await tx.insert(auditLogs).values({
          action: "user.create",
          entityType: "user",
          entityId: created!.id,
          summary: `Created ${ROLE_LABELS[args.role]} account from the command line`,
        });
      });
      console.log(`✓ Created ${args.email} as ${ROLE_LABELS[args.role]}.`);
    }

    console.log(`\n  One-time password: ${password}\n`);
    console.log("  It is shown only now. Pass it on privately; it must be changed at first sign-in at /admin/login.");
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error("✗", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
