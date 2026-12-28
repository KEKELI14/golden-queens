import { describe, expect, it } from "vitest";
import { accessChangeSchema, accountState, newAccountSchema, removesLastSuperAdmin, type AccountAccess } from "./schema";

const SUPER: AccountAccess = { role: "super_admin", isActive: true };
const NOW = new Date("2026-12-28T12:00:00Z");

describe("new account form", () => {
  it("trims and lower-cases the email address", () => {
    const parsed = newAccountSchema.safeParse({ name: " Ama Mensah ", email: "  Ama.Mensah@Example.ORG ", role: "editor" });
    expect(parsed.success && parsed.data).toEqual({ name: "Ama Mensah", email: "ama.mensah@example.org", role: "editor" });
  });

  it("rejects a missing name, a bad email and an unknown role", () => {
    const parsed = newAccountSchema.safeParse({ name: "", email: "not-an-email", role: "owner" });
    expect(parsed.success).toBe(false);
    const fields = parsed.success ? [] : parsed.error.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["name", "email", "role"]));
  });
});

describe("access change", () => {
  const id = "0b1c7d4e-6a2f-4c3b-9d8e-1f2a3b4c5d6e";

  it("reads the two allowed values as booleans", () => {
    expect(accessChangeSchema.parse({ id, active: "true" }).active).toBe(true);
    expect(accessChangeSchema.parse({ id, active: "false" }).active).toBe(false);
  });

  it("rejects anything else", () => {
    expect(accessChangeSchema.safeParse({ id, active: "yes" }).success).toBe(false);
  });
});

describe("removesLastSuperAdmin", () => {
  it("refuses to demote or deactivate the only active super administrator", () => {
    expect(removesLastSuperAdmin(SUPER, { ...SUPER, role: "content_admin" }, 1)).toBe(true);
    expect(removesLastSuperAdmin(SUPER, { ...SUPER, isActive: false }, 1)).toBe(true);
  });

  it("allows it when another active super administrator remains", () => {
    expect(removesLastSuperAdmin(SUPER, { ...SUPER, role: "editor" }, 2)).toBe(false);
    expect(removesLastSuperAdmin(SUPER, { ...SUPER, isActive: false }, 2)).toBe(false);
  });

  it("ignores changes to accounts that are not counted", () => {
    expect(removesLastSuperAdmin({ role: "editor", isActive: true }, { role: "content_admin", isActive: true }, 1)).toBe(false);
    expect(removesLastSuperAdmin({ role: "super_admin", isActive: false }, { role: "editor", isActive: false }, 1)).toBe(false);
    expect(removesLastSuperAdmin(SUPER, SUPER, 1)).toBe(false);
  });
});

describe("accountState", () => {
  const settled = { isActive: true, lockedUntil: null, mustChangePassword: false, lastLoginAt: NOW };

  it("describes an ordinary account as active", () => {
    expect(accountState(settled, NOW)).toBe("active");
  });

  it("puts deactivation before everything else", () => {
    expect(accountState({ ...settled, isActive: false, lockedUntil: new Date("2026-12-28T13:00:00Z"), mustChangePassword: true }, NOW)).toBe("deactivated");
  });

  it("shows a lock only while it lasts", () => {
    expect(accountState({ ...settled, lockedUntil: new Date("2026-12-28T12:10:00Z") }, NOW)).toBe("locked");
    expect(accountState({ ...settled, lockedUntil: new Date("2026-12-28T11:50:00Z") }, NOW)).toBe("active");
  });

  it("tells a new account from a reset one", () => {
    expect(accountState({ ...settled, mustChangePassword: true, lastLoginAt: null }, NOW)).toBe("awaiting_first_sign_in");
    expect(accountState({ ...settled, mustChangePassword: true }, NOW)).toBe("must_change_password");
  });
});
