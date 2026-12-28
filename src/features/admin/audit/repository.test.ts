import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { users } from "@/db/schema";
import { recordAudit } from "@/lib/audit/audit";
import { createTestDb, type TestDatabase } from "@/test/db";
import { listAuditEntries, type AuditQuery } from "./repository";

let testDb: TestDatabase;
let editorId: string;
let otherId: string;

const ALL: AuditQuery = { q: "", status: null, page: 1, account: null };

beforeAll(async () => {
  testDb = await createTestDb();
  const [editor, other] = await testDb.db
    .insert(users)
    .values([
      { email: "abena@example.org", name: "Abena Darko", passwordHash: "x" },
      { email: "yaw@example.org", name: "Yaw Mensah", passwordHash: "x" },
    ])
    .returning();
  editorId = editor!.id;
  otherId = other!.id;
  const abena = { id: editorId, email: "abena@example.org" };
  const yaw = { id: otherId, email: "yaw@example.org" };
  // Recorded oldest first.
  await recordAudit(testDb.db, { actor: abena, action: "auth.login", entityType: "session", summary: "Signed in", ipHash: "hash-of-ip" });
  await recordAudit(testDb.db, { actor: abena, action: "article.create", entityType: "article", entityId: "a1", summary: "Created \"Season opener\"" });
  await recordAudit(testDb.db, { actor: yaw, action: "fixture.result", entityType: "fixture", entityId: "f1", summary: "Result: 2-1 win" });
  await recordAudit(testDb.db, { actor: null, action: "auth.login_failed", entityType: "user", entityId: editorId, summary: "Sign-in refused: wrong password" });
  await recordAudit(testDb.db, { actor: yaw, action: "news_category.delete", entityType: "news_category", entityId: "c1", summary: "Deleted 100% category" });
});

afterAll(async () => {
  await testDb.close();
});

describe("the audit log", () => {
  it("lists entries newest first, with the actor's current name and no IP hash", async () => {
    const { rows, total } = await listAuditEntries(testDb.db, ALL);
    expect(total).toBe(5);
    expect(rows.map((row) => row.action)).toEqual(["news_category.delete", "auth.login_failed", "fixture.result", "article.create", "auth.login"]);
    expect(rows[0]).toMatchObject({ actorName: "Yaw Mensah", actorEmail: "yaw@example.org" });
    expect(rows[1]).toMatchObject({ actorId: null, actorEmail: null, actorName: null });
    expect(rows[0]).not.toHaveProperty("ipHash");
    expect(rows[0]).not.toHaveProperty("metadata");
  });

  it("filters by area", async () => {
    const signIns = await listAuditEntries(testDb.db, { ...ALL, status: "sign_in" });
    expect(signIns.rows.map((row) => row.action)).toEqual(["auth.login_failed", "auth.login"]);
    const news = await listAuditEntries(testDb.db, { ...ALL, status: "news" });
    expect(news.rows.map((row) => row.action)).toEqual(["news_category.delete", "article.create"]);
  });

  it("shows an account's own actions and the sign-ins refused for it", async () => {
    const { rows } = await listAuditEntries(testDb.db, { ...ALL, account: editorId });
    expect(rows.map((row) => row.action)).toEqual(["auth.login_failed", "article.create", "auth.login"]);
  });

  it("searches summaries, emails and action names, treating wildcards as text", async () => {
    expect((await listAuditEntries(testDb.db, { ...ALL, q: "season" })).total).toBe(1);
    expect((await listAuditEntries(testDb.db, { ...ALL, q: "yaw@" })).total).toBe(2);
    expect((await listAuditEntries(testDb.db, { ...ALL, q: "fixture.result" })).total).toBe(1);
    expect((await listAuditEntries(testDb.db, { ...ALL, q: "100%" })).total).toBe(1);
    expect((await listAuditEntries(testDb.db, { ...ALL, q: "%" })).total).toBe(1);
  });
});
