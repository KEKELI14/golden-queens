import { describe, expect, it } from "vitest";
import { containsPattern, escapeLike, listHref, offsetFor, pageCount, parseListParams } from "./list-params";

describe("parseListParams", () => {
  it("reads the search, a known status and the page", () => {
    expect(parseListParams({ q: "  accra   ladies ", status: "draft", page: "3" }, ["draft", "published"])).toEqual({
      q: "accra ladies",
      status: "draft",
      page: 3,
    });
  });

  it("ignores unknown statuses and bad page numbers", () => {
    expect(parseListParams({ status: "deleted", page: "-2" }, ["draft"])).toEqual({ q: "", status: null, page: 1 });
    expect(parseListParams({ page: "1.5" }).page).toBe(1);
    expect(parseListParams({ page: "99999999" }).page).toBe(10_000);
  });

  it("takes the first of repeated parameters and caps the search length", () => {
    expect(parseListParams({ q: ["first", "second"] }).q).toBe("first");
    expect(parseListParams({ q: "x".repeat(500) }).q).toHaveLength(100);
  });
});

describe("LIKE patterns", () => {
  it("escapes wildcards so they match literally", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
    expect(containsPattern("a_b")).toBe("%a\\_b%");
  });
});

describe("paging", () => {
  it("counts pages and offsets", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(26)).toBe(2);
    expect(offsetFor(3)).toBe(50);
  });

  it("builds list links that keep the filters", () => {
    expect(listHref("/admin/news", { q: "cup", status: "draft", page: 2 }, { page: 3 })).toBe(
      "/admin/news?q=cup&status=draft&page=3",
    );
    expect(listHref("/admin/news", { q: "cup", page: 4 }, { q: "", page: 1 })).toBe("/admin/news");
  });
});
