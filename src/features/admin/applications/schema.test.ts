import { describe, expect, it } from "vitest";
import { parseInput } from "../form-input";
import {
  APPLICATION_FILTER_OPTIONS,
  APPLICATION_STATUSES,
  applicantAge,
  applicationReviewSchema,
  MAX_ADMIN_NOTES,
  statusChangeSummary,
  statusesFor,
} from "./schema";

const ID = "6f1c1a52-6d1e-4d8f-9a39-2f1d6f9f0b11";

describe("statusesFor", () => {
  it("returns no filter when none is chosen", () => {
    expect(statusesFor(null)).toBeNull();
  });

  it("expands 'pending' to every status still waiting for a decision", () => {
    expect(statusesFor("pending")).toEqual(["received", "under_review"]);
  });

  it("keeps a single status as it is", () => {
    expect(statusesFor("trial_invited")).toEqual(["trial_invited"]);
  });

  it("offers the pending filter and every status", () => {
    expect(APPLICATION_FILTER_OPTIONS.map((option) => option.value)).toEqual(["pending", ...APPLICATION_STATUSES]);
  });
});

describe("applicantAge", () => {
  it("counts whole years today and on the day she applied", () => {
    expect(applicantAge("2010-06-15", "2027-01-15", "2026-06-14")).toEqual({ now: 16, whenApplied: 15, isMinor: true });
  });

  it("treats an 18th birthday as adult from the day itself", () => {
    expect(applicantAge("2009-01-15", "2027-01-15", "2026-12-01").isMinor).toBe(false);
    expect(applicantAge("2009-01-16", "2027-01-15", "2026-12-01").isMinor).toBe(true);
  });
});

describe("applicationReviewSchema", () => {
  it("accepts a status with blank notes stored as null", () => {
    const parsed = parseInput(applicationReviewSchema, { id: ID, status: "under_review", adminNotes: "   " });
    expect(parsed).toEqual({ ok: true, data: { id: ID, status: "under_review", adminNotes: null } });
  });

  it("refuses a status the club does not use", () => {
    const parsed = parseInput(applicationReviewSchema, { id: ID, status: "hired", adminNotes: "" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.fieldErrors.status).toBeDefined();
  });

  it("refuses notes over the limit", () => {
    const parsed = parseInput(applicationReviewSchema, { id: ID, status: "received", adminNotes: "x".repeat(MAX_ADMIN_NOTES + 1) });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.fieldErrors.adminNotes).toBeDefined();
  });

  it("refuses a missing id", () => {
    expect(parseInput(applicationReviewSchema, { id: "", status: "received" }).ok).toBe(false);
  });
});

describe("statusChangeSummary", () => {
  it("names the application by reference and the statuses by label", () => {
    expect(statusChangeSummary("GQ-AB12-CD34", "received", "trial_invited")).toBe("GQ-AB12-CD34: New to Invited to a trial");
  });
});
