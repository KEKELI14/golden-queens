import { eq, inArray } from "drizzle-orm";
import type { Database } from "@/db/client";
import { siteSettings, users } from "@/db/schema";
import { PUBLIC_SETTING_KEYS, type SettingKey } from "@/lib/settings/schema";

export interface StoredSetting {
  value: unknown;
  updatedAt: Date;
  updatedByName: string | null;
}

/** The public settings as stored, with who changed each last; keys never saved are absent. */
export async function readStoredSettings(db: Database): Promise<Partial<Record<SettingKey, StoredSetting>>> {
  const rows = await db
    .select({ key: siteSettings.key, value: siteSettings.value, updatedAt: siteSettings.updatedAt, updatedByName: users.name })
    .from(siteSettings)
    .leftJoin(users, eq(users.id, siteSettings.updatedBy))
    .where(inArray(siteSettings.key, [...PUBLIC_SETTING_KEYS]));
  const stored: Partial<Record<SettingKey, StoredSetting>> = {};
  for (const row of rows) {
    stored[row.key as SettingKey] = { value: row.value, updatedAt: row.updatedAt, updatedByName: row.updatedByName };
  }
  return stored;
}

export async function saveSetting(db: Database, key: SettingKey, value: unknown, userId: string): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ key, value, updatedBy: userId })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedBy: userId, updatedAt: new Date() } });
}

export async function deleteSetting(db: Database, key: SettingKey): Promise<boolean> {
  const deleted = await db.delete(siteSettings).where(eq(siteSettings.key, key)).returning({ key: siteSettings.key });
  return deleted.length > 0;
}
