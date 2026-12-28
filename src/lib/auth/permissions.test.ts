import { describe, expect, it } from "vitest";
import { can, isRole, PERMISSIONS, permissionsFor, ROLE_DESCRIPTIONS, ROLE_LABELS, ROLES } from "./permissions";

describe("can", () => {
  it("gives the super administrator every permission", () => {
    expect(PERMISSIONS.every((permission) => can("super_admin", permission))).toBe(true);
  });

  it("keeps editors to drafting news and uploading media", () => {
    expect(permissionsFor("editor")).toEqual(["news:write", "media:upload"]);
  });

  it.each(["applications:view", "enquiries:manage", "subscribers:manage", "settings:manage", "users:manage", "audit:view"] as const)(
    "never lets an editor reach %s",
    (permission) => {
      expect(can("editor", permission)).toBe(false);
    },
  );

  it("lets content administrators publish and handle applications, but not accounts, settings or erasure", () => {
    expect(can("content_admin", "news:publish")).toBe(true);
    expect(can("content_admin", "applications:manage")).toBe(true);
    expect(can("content_admin", "applications:delete")).toBe(false);
    expect(can("content_admin", "users:manage")).toBe(false);
    expect(can("content_admin", "settings:manage")).toBe(false);
    expect(can("content_admin", "subscribers:manage")).toBe(false);
    expect(can("content_admin", "audit:view")).toBe(false);
  });

  it("grants each role everything the role below it has", () => {
    const editor = permissionsFor("editor");
    const contentAdmin = permissionsFor("content_admin");

    expect(editor.every((permission) => contentAdmin.includes(permission))).toBe(true);
    expect(contentAdmin.every((permission) => can("super_admin", permission))).toBe(true);
  });
});

describe("role metadata", () => {
  it("labels and describes every role", () => {
    for (const role of ROLES) {
      expect(ROLE_LABELS[role]).toBeTruthy();
      expect(ROLE_DESCRIPTIONS[role]).toBeTruthy();
    }
  });

  it("recognises only real roles", () => {
    expect(isRole("editor")).toBe(true);
    expect(isRole("owner")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
