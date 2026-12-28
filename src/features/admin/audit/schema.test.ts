import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AUDIT_AREA_VALUES, AUDIT_AREAS, areaOf, parseAccountFilter } from "./schema";

const SRC = fileURLToPath(new URL("../../..", import.meta.url));

/** Every action prefix the code records, read from the source: `action: "fixture.result"`, plus the inbox kinds' entity types. */
function recordedPrefixes(): Set<string> {
  const prefixes = new Set<string>();
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
  for (const file of files) {
    const text = readFileSync(join(SRC, file), "utf8");
    for (const match of text.matchAll(/action: [^"\n]*"([a-z_]+)\./g)) prefixes.add(match[1]!);
    for (const match of text.matchAll(/entityType: "([a-z_]+)",\s*noun:/g)) prefixes.add(match[1]!);
  }
  return prefixes;
}

describe("audit areas", () => {
  it("puts actions in the area named by their first part", () => {
    expect(areaOf("auth.login_failed")).toBe("sign_in");
    expect(areaOf("fixture.squad_add")).toBe("matches");
    expect(areaOf("news_category.delete")).toBe("news");
    expect(areaOf("message.status")).toBe("inbox");
    expect(areaOf("something.new")).toBeNull();
  });

  it("gives every action the code records an area", () => {
    const prefixes = recordedPrefixes();
    expect(prefixes).toContain("enquiry");
    expect(prefixes).toContain("auth");
    const missing = [...prefixes].filter((prefix) => areaOf(`${prefix}.x`) === null);
    expect(missing).toEqual([]);
  });

  it("lists each prefix in one area only", () => {
    const all = AUDIT_AREA_VALUES.flatMap((area) => [...AUDIT_AREAS[area].prefixes]);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("parseAccountFilter", () => {
  it("accepts an account id and ignores anything else", () => {
    expect(parseAccountFilter("0b1c7d4e-6a2f-4c3b-9d8e-1f2a3b4c5d6e")).toBe("0b1c7d4e-6a2f-4c3b-9d8e-1f2a3b4c5d6e");
    expect(parseAccountFilter("1 OR 1=1")).toBeNull();
    expect(parseAccountFilter(undefined)).toBeNull();
  });
});
