import { describe, expect, it } from "vitest";
import { csvCell, exportFileName, subscribersCsv } from "./schema";

describe("csvCell", () => {
  it("leaves plain values alone", () => {
    expect(csvCell("ama@example.org")).toBe("ama@example.org");
  });

  it("quotes values with commas, quotes or line breaks", () => {
    expect(csvCell("Ama, Jr")).toBe('"Ama, Jr"');
    expect(csvCell('Ama "AJ"')).toBe('"Ama ""AJ"""');
    expect(csvCell("Ama\nMensah")).toBe('"Ama\nMensah"');
  });

  it.each(["=HYPERLINK(\"http://x\")", "+233", "-1", "@SUM(A1)"])("keeps %s as text, not a formula", (value) => {
    const cell = csvCell(value);
    expect(cell.startsWith(`"'`)).toBe(true);
  });
});

describe("subscribersCsv", () => {
  it("writes a header and one line per subscriber, with CRLF endings", () => {
    const csv = subscribersCsv([
      { email: "ama@example.org", firstName: "Ama", confirmedAt: new Date("2027-01-02T03:04:05Z") },
      { email: "esi@example.org", firstName: null, confirmedAt: null },
    ]);
    expect(csv).toBe("Email,First name,Confirmed (UTC)\r\nama@example.org,Ama,2027-01-02T03:04:05.000Z\r\nesi@example.org,,\r\n");
  });

  it("writes only the header for an empty list", () => {
    expect(subscribersCsv([])).toBe("Email,First name,Confirmed (UTC)\r\n");
  });
});

describe("exportFileName", () => {
  it("dates the file", () => {
    expect(exportFileName(new Date("2027-03-04T23:00:00Z"))).toBe("golden-queens-newsletter-2027-03-04.csv");
  });
});
