import { describe, expect, it } from "vitest";
import { shortDateIn } from "@/lib/dates";

// "Latest done" on a Projects card: the date is the person's own calendar day, not the UTC day.
describe("shortDateIn", () => {
  it("shows a late-evening New York tick on the New York day", () => {
    // 9:44 pm on Dec 22 in New York is 02:44 on Dec 23 in UTC.
    expect(shortDateIn("2026-12-23T02:44:00Z", "America/New_York")).toBe("Dec 22, 2026");
    expect(shortDateIn("2026-12-23T02:44:00Z", "UTC")).toBe("Dec 23, 2026");
  });
  it("shows an early-morning Auckland tick on the Auckland day", () => {
    expect(shortDateIn("2026-12-22T11:30:00Z", "Pacific/Auckland")).toBe("Dec 23, 2026");
  });
  it("falls back to UTC for a zone it does not know", () => {
    expect(shortDateIn("2026-12-23T02:44:00Z", "Not/AZone")).toBe("Dec 23, 2026");
  });
});
