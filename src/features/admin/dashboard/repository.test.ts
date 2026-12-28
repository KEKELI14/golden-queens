import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { academyApplications, articles, auditLogs, contactMessages, fixtures, players, users } from "@/db/schema";
import { createTestDb, type TestDatabase } from "@/test/db";
import { loadDashboard } from "./repository";

let testDb: TestDatabase;
let editorId: string;
const NOW = new Date("2027-02-01T12:00:00Z");

const application = (reference: string, status: "received" | "accepted") => ({
  reference,
  status,
  firstName: "Demo",
  lastName: "Applicant",
  dateOfBirth: "2008-01-01",
  area: "Tema",
  email: `${reference.toLowerCase()}@example.org`,
  phone: "+233200000000",
  consentGivenBy: "applicant",
  consentDataProcessing: true,
  consentSafeguarding: true,
  consentedAt: NOW,
});

beforeAll(async () => {
  testDb = await createTestDb();
  const { db } = testDb;
  const [editor] = await db.insert(users).values({ email: "editor@example.org", name: "Editor", passwordHash: "x" }).returning();
  editorId = editor!.id;

  await db.insert(articles).values([
    { slug: "published-one", title: "One", status: "published", publishedAt: NOW, isDemo: true },
    { slug: "published-two", title: "Two", status: "published", publishedAt: NOW, isDemo: true },
    { slug: "draft-one", title: "Draft", isDemo: true },
  ]);
  await db.insert(players).values([
    {
      slug: "demo-player",
      firstName: "Demo",
      lastName: "Player",
      position: "forward",
      status: "published",
      publishedAt: NOW,
      publicationConsent: true,
      consentGivenBy: "player",
      consentRecordedAt: NOW,
      isDemo: true,
    },
    { slug: "demo-draft", firstName: "Demo", lastName: "Draft", position: "defender", isDemo: true },
  ]);
  await db.insert(fixtures).values([
    {
      slug: "past-result",
      opponentName: "Demo Past FC",
      kickoffAt: new Date("2027-01-10T15:00:00Z"),
      status: "completed",
      goalsFor: 2,
      goalsAgainst: 1,
      isDemo: true,
    },
    { slug: "next-match", opponentName: "Demo Next FC", kickoffAt: new Date("2027-02-10T15:00:00Z"), isDemo: true },
    { slug: "stale-scheduled", opponentName: "Demo Stale FC", kickoffAt: new Date("2027-01-20T15:00:00Z"), isDemo: true },
  ]);
  await db.insert(academyApplications).values([application("GQ-TEST-0001", "received"), application("GQ-TEST-0002", "accepted")]);
  await db
    .insert(contactMessages)
    .values({ reference: "GQ-MSG-0001", name: "Visitor", email: "v@example.org", topic: "general", subject: "Hello", message: "Hi" });
  await db.insert(auditLogs).values([
    { actorId: editorId, actorEmail: "editor@example.org", action: "article.create", entityType: "article", summary: "Created Draft" },
    { actorEmail: "someone@example.org", action: "auth.login", entityType: "session", summary: "Signed in" },
  ]);
});

afterAll(async () => {
  await testDb.close();
});

describe("loadDashboard", () => {
  it("counts real records and lists upcoming fixtures and results", async () => {
    const data = await loadDashboard(testDb.db, { now: NOW, includeApplications: true, includeInbox: true, activityActorId: null });

    expect(data.articles).toEqual({ published: 2, drafts: 1 });
    expect(data.squad).toEqual({ published: 1, total: 2 });
    expect(data.upcoming.map((fixture) => fixture.opponentName)).toEqual(["Demo Next FC"]);
    expect(data.results.map((fixture) => [fixture.opponentName, fixture.goalsFor, fixture.goalsAgainst])).toEqual([
      ["Demo Past FC", 2, 1],
    ]);
    expect(data.applications).toEqual({ pending: 1, total: 2 });
    expect(data.inbox).toEqual({ enquiries: 0, messages: 1 });
    expect(data.activity).toHaveLength(2);
  });

  it("leaves out private totals for roles that may not see them, and shows only the viewer's own activity", async () => {
    const data = await loadDashboard(testDb.db, { now: NOW, includeApplications: false, includeInbox: false, activityActorId: editorId });

    expect(data.applications).toBeNull();
    expect(data.inbox).toBeNull();
    expect(data.activity.map((entry) => entry.action)).toEqual(["article.create"]);
  });
});
