import { describe, expect, it } from "vitest";
import {
  generateTemporaryPassword,
  hashPassword,
  newPasswordSchema,
  verifyAgainstDummy,
  verifyPassword,
  type ScryptParams,
} from "./password";

// Light parameters keep the suite fast; production uses DEFAULT_SCRYPT_PARAMS.
const FAST: ScryptParams = { N: 2 ** 10, r: 8, p: 1 };

describe("hashPassword and verifyPassword", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const stored = await hashPassword("correct horse battery staple", FAST);

    expect(stored).toMatch(/^scrypt\$1024\$8\$1\$[\w-]+\$[\w-]+$/);
    expect(await verifyPassword("correct horse battery staple", stored)).toBe(true);
    expect(await verifyPassword("correct horse battery stapler", stored)).toBe(false);
  });

  it("salts every hash", async () => {
    const first = await hashPassword("same password twice", FAST);
    const second = await hashPassword("same password twice", FAST);

    expect(first).not.toBe(second);
  });

  it("treats canonically equivalent Unicode spellings as the same password", async () => {
    const composed = "café au lait 2026";
    const decomposed = "café au lait 2026";
    const stored = await hashPassword(composed, FAST);

    expect(await verifyPassword(decomposed, stored)).toBe(true);
  });

  it.each([
    ["an empty string", ""],
    ["another algorithm", "bcrypt$10$abc$def"],
    ["a non power-of-two cost", "scrypt$1000$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"],
    ["an excessive cost", "scrypt$1073741824$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"],
    ["a truncated key", "scrypt$1024$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAA"],
  ])("never matches %s", async (_label, stored) => {
    expect(await verifyPassword("anything at all", stored)).toBe(false);
  });

  it("does the dummy check without matching", async () => {
    expect(await verifyAgainstDummy("whatever was typed")).toBe(false);
  });
});

describe("newPasswordSchema", () => {
  it("accepts a long passphrase", () => {
    expect(newPasswordSchema.safeParse("golden queens 2026 stronger").success).toBe(true);
  });

  it.each([
    ["too short", "short pass"],
    ["too long", "x".repeat(60) + "y".repeat(60) + "abcdefghi"],
    ["too repetitive", "aaaabbbbaaaabbbb"],
  ])("rejects a password that is %s", (_label, value) => {
    expect(newPasswordSchema.safeParse(value).success).toBe(false);
  });
});

describe("generateTemporaryPassword", () => {
  it("makes four groups of unambiguous characters", () => {
    const password = generateTemporaryPassword();

    expect(password).toMatch(/^[a-hjkmnp-z2-9]{5}(-[a-hjkmnp-z2-9]{5}){3}$/);
    expect(newPasswordSchema.safeParse(password).success).toBe(true);
  });

  it("does not repeat", () => {
    const seen = new Set(Array.from({ length: 50 }, generateTemporaryPassword));

    expect(seen.size).toBe(50);
  });
});
