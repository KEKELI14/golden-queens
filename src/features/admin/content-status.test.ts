import { describe, expect, it } from "vitest";
import { statusAuditAction, statusChangeMessage, statusChangeSchema, statusUpdate } from "./content-status";

const NOW = new Date("2027-03-01T10:00:00Z");
const EARLIER = new Date("2027-02-01T10:00:00Z");
const LATER = new Date("2027-04-01T10:00:00Z");

describe("statusUpdate", () => {
  it("stamps the current time when a record is first published", () => {
    expect(statusUpdate("published", null, NOW)).toEqual({ status: "published", publishedAt: NOW });
  });

  it("keeps the original date when a withdrawn record is published again", () => {
    expect(statusUpdate("published", EARLIER, NOW)).toEqual({ status: "published", publishedAt: EARLIER });
  });

  it("keeps a future date, so the record stays scheduled", () => {
    expect(statusUpdate("published", LATER, NOW).publishedAt).toBe(LATER);
  });

  it("keeps the publication date as history when a record leaves the site", () => {
    expect(statusUpdate("draft", EARLIER, NOW)).toEqual({ status: "draft", publishedAt: EARLIER });
    expect(statusUpdate("archived", EARLIER, NOW)).toEqual({ status: "archived", publishedAt: EARLIER });
  });
});

describe("statusAuditAction", () => {
  it("names each move", () => {
    expect(statusAuditAction("article", "draft", "published")).toBe("article.publish");
    expect(statusAuditAction("article", "published", "draft")).toBe("article.unpublish");
    expect(statusAuditAction("article", "published", "archived")).toBe("article.archive");
    expect(statusAuditAction("article", "archived", "draft")).toBe("article.restore");
  });
});

describe("statusChangeMessage", () => {
  it("says when a published record is only scheduled", () => {
    expect(statusChangeMessage("Article", "published", LATER, NOW)).toMatch(/scheduled/);
    expect(statusChangeMessage("Article", "published", NOW, NOW)).toMatch(/now live/);
  });
});

describe("statusChangeSchema", () => {
  it("accepts a record id and a known status only", () => {
    const id = "6f1c2a52-3d4e-4b8f-9a1b-2c3d4e5f6a7b";
    expect(statusChangeSchema.safeParse({ id, status: "published" }).success).toBe(true);
    expect(statusChangeSchema.safeParse({ id, status: "deleted" }).success).toBe(false);
    expect(statusChangeSchema.safeParse({ id: "1; drop table", status: "draft" }).success).toBe(false);
  });
});
