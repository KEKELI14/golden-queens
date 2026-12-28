import { describe, expect, it } from "vitest";
import { isStorageKey, readLocalFile, resolveStorage, storageFor } from "./storage";

describe("isStorageKey", () => {
  it("accepts only the keys the local driver creates", () => {
    expect(isStorageKey("2027/abcdefghijklmnop_-1234.webp")).toBe(true);
    for (const key of ["../.env.local", "2027/../../secret.webp", "2027/short.webp", "2027/ABCDEFGHIJKLMNOPQR.webp", "2027/abcdefghijklmnopqr.svg", "/etc/passwd"]) {
      expect(isStorageKey(key)).toBe(false);
    }
  });

  it("never reads a path outside the uploads folder", async () => {
    expect(await readLocalFile("../../package.json")).toBeNull();
  });
});

describe("resolveStorage", () => {
  it("uses Blob whenever its token is set", () => {
    expect(resolveStorage({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_test_token", VERCEL: "1" })?.driver).toBe("blob");
  });

  it("refuses uploads on Vercel without Blob, rather than writing to a disk that is thrown away", () => {
    expect(resolveStorage({ VERCEL: "1" })).toBeNull();
  });

  it("keeps files on disk elsewhere", () => {
    expect(resolveStorage({})?.driver).toBe("local");
  });

  it("finds the storage that holds an existing file", () => {
    expect(storageFor("local", {})?.driver).toBe("local");
    expect(storageFor("blob", {})).toBeNull();
    expect(storageFor(null, {})).toBeNull();
  });
});
