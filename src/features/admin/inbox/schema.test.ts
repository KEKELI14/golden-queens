import { describe, expect, it } from "vitest";
import { parseInput } from "../form-input";
import { INBOX_FILTER_OPTIONS, INBOX_STATUSES, inboxReviewSchema, inboxStatusesFor, inboxStatusSummary, MAX_INBOX_NOTES } from "./schema";

const ID = "6f1c1a52-6d1e-4d8f-9a39-2f1d6f9f0b11";

describe("inboxStatusesFor", () => {
  it("expands 'open' to new and in progress", () => {
    expect(inboxStatusesFor("open")).toEqual(["new", "in_progress"]);
  });

  it("keeps a single status and returns no filter for none", () => {
    expect(inboxStatusesFor("closed")).toEqual(["closed"]);
    expect(inboxStatusesFor(null)).toBeNull();
  });

  it("offers the open filter and every status", () => {
    expect(INBOX_FILTER_OPTIONS.map((option) => option.value)).toEqual(["open", ...INBOX_STATUSES]);
  });
});

describe("inboxReviewSchema", () => {
  it("accepts a status and trims the notes", () => {
    expect(parseInput(inboxReviewSchema, { id: ID, status: "responded", adminNotes: "  Replied by phone.  " })).toEqual({
      ok: true,
      data: { id: ID, status: "responded", adminNotes: "Replied by phone." },
    });
  });

  it("refuses an unknown status and notes over the limit", () => {
    expect(parseInput(inboxReviewSchema, { id: ID, status: "archived" }).ok).toBe(false);
    expect(parseInput(inboxReviewSchema, { id: ID, status: "new", adminNotes: "x".repeat(MAX_INBOX_NOTES + 1) }).ok).toBe(false);
  });
});

describe("inboxStatusSummary", () => {
  it("names the item by its reference", () => {
    expect(inboxStatusSummary("GQ-MSG-AAAA", "new", "responded")).toBe("GQ-MSG-AAAA: New to Replied");
  });
});
