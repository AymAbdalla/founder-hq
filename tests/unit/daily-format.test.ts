import { describe, expect, it } from "vitest";
import { attemptText, dayText, missingText, startedAgain, todayText } from "@/lib/daily/format";
import { computeProgress } from "@/lib/daily/progress";

const challenge = { length_days: 30, start_date: "2026-12-01", tracked_from: "2026-12-01", ended_on: null };
const must = [{ id: "a", added_on: "2026-12-01", removed_on: null }];

describe("daily words", () => {
  it("writes an attempt in one line", () => {
    expect(attemptText({ startDay: "2026-12-02", endDay: "2026-12-09", days: 7, outcome: "reset" }, 30)).toBe("Dec 2 – Dec 9 · reached day 8 · reset");
    expect(attemptText({ startDay: "2026-12-02", endDay: "2026-12-31", days: 30, outcome: "completed" }, 30)).toBe("Dec 2 – Dec 31 · all 30 days · completed");
    expect(attemptText({ startDay: "2026-12-02", endDay: "2026-12-05", days: 1, outcome: "ended" }, 30)).toBe("Dec 2 – Dec 5 · 1 day done · ended");
  });

  it("says Day 1 again only after a reset", () => {
    const first = computeProgress({ challenge, mustDos: must, ticks: [], pauses: [], today: "2026-12-01" });
    expect(startedAgain(first)).toBe(false);
    expect(dayText(first, 30, "2026-12-01")).toBe("Day 1 of 30");
    const again = computeProgress({ challenge, mustDos: must, ticks: [], pauses: [], today: "2026-12-02" });
    expect(dayText(again, 30, "2026-12-01")).toBe("Day 1 again");
    expect(todayText(again)).toBe("0 of 1 done today");
  });

  it("names paused, upcoming and the fix note", () => {
    const paused = computeProgress({ challenge, mustDos: must, ticks: [], pauses: [{ start_day: "2026-12-01", end_day: null }], today: "2026-12-02" });
    expect(dayText(paused, 30, "2026-12-01")).toBe("Paused");
    const soon = computeProgress({ challenge: { ...challenge, start_date: "2026-12-30", tracked_from: "2026-12-30" }, mustDos: must, ticks: [], pauses: [], today: "2026-12-02" });
    expect(dayText(soon, 30, "2026-12-30")).toBe("Starts Dec 30");
    expect(missingText(1)).toBe("Yesterday is missing 1 must-do. You can still fix it until midnight.");
    expect(missingText(2)).toContain("2 must-dos");
  });
});
