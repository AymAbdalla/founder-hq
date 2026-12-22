import { describe, expect, it } from "vitest";
import {
  MAX_DATE,
  MIN_DATE,
  calendarHref,
  clampDate,
  dayItems,
  fullDateLabel,
  monthWeeks,
  parseDate,
  parseView,
  periodLabel,
  periodRange,
  shiftPeriod,
  weekDays,
  weekStart,
} from "@/lib/calendar";

describe("parseView and parseDate", () => {
  it("accepts the two views and falls back to month", () => {
    expect(parseView("week")).toBe("week");
    expect(parseView("month")).toBe("month");
    expect(parseView("year")).toBe("month");
    expect(parseView(undefined)).toBe("month");
    expect(parseView(["week", "month"])).toBe("week");
  });
  it("accepts a real date and falls back to today otherwise", () => {
    expect(parseDate("2026-12-22", "2026-01-01")).toBe("2026-12-22");
    expect(parseDate("2026-02-30", "2026-01-01")).toBe("2026-01-01");
    expect(parseDate("tomorrow", "2026-01-01")).toBe("2026-01-01");
    expect(parseDate(undefined, "2026-01-01")).toBe("2026-01-01");
    expect(parseDate("2027-03-04", "2026-01-01")).toBe("2027-03-04");
  });
  it("keeps dates inside the supported years", () => {
    expect(clampDate("1800-05-05")).toBe(MIN_DATE);
    expect(clampDate("2300-05-05")).toBe(MAX_DATE);
    expect(parseDate("9999-12-31", "2026-01-01")).toBe(MAX_DATE);
    expect(parseDate("0001-01-01", "2026-01-01")).toBe("2026-01-01");
  });
});

describe("weeks start on Monday", () => {
  it("finds the Monday of any day", () => {
    expect(weekStart("2026-12-21")).toBe("2026-12-21"); // a Monday
    expect(weekStart("2026-12-27")).toBe("2026-12-21"); // the Sunday after
    expect(weekStart("2026-12-22")).toBe("2026-12-21");
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // across the year end
  });
  it("lists seven days", () => {
    expect(weekDays("2026-12-24")).toEqual([
      "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27",
    ]);
  });
});

describe("monthWeeks", () => {
  it("covers December 2026 in five whole weeks, Monday first", () => {
    const weeks = monthWeeks("2026-12-15");
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toBe("2026-11-30");
    expect(weeks[4][6]).toBe("2027-01-03");
    for (const w of weeks) expect(w).toHaveLength(7);
  });
  it("needs only four weeks when February starts on a Monday", () => {
    const weeks = monthWeeks("2027-02-10"); // Feb 2027 starts on Monday, has 28 days
    expect(weeks).toHaveLength(4);
    expect(weeks[0][0]).toBe("2027-02-01");
    expect(weeks[3][6]).toBe("2027-02-28");
  });
  it("needs six weeks when a long month starts late in the week", () => {
    const weeks = monthWeeks("2026-03-01"); // 1 Mar 2026 is a Sunday, 31 days
    expect(weeks).toHaveLength(6);
    expect(weeks[0][0]).toBe("2026-02-23");
    expect(weeks[5][6]).toBe("2026-04-05");
  });
  it("handles a leap February", () => {
    const flat = monthWeeks("2028-02-10").flat();
    expect(flat).toContain("2028-02-29");
    expect(flat).not.toContain("2028-02-30");
    expect(flat[0]).toBe("2028-01-31");
  });
  it("has no gaps or repeats", () => {
    const flat = monthWeeks("2026-07-04").flat();
    expect(new Set(flat).size).toBe(flat.length);
  });
});

describe("shiftPeriod", () => {
  it("moves a month and keeps the day, or the month's last day", () => {
    expect(shiftPeriod("month", "2026-12-15", 1)).toBe("2027-01-15");
    expect(shiftPeriod("month", "2026-01-15", -1)).toBe("2025-12-15");
    expect(shiftPeriod("month", "2026-03-31", -1)).toBe("2026-02-28");
    expect(shiftPeriod("month", "2028-03-31", -1)).toBe("2028-02-29");
    expect(shiftPeriod("month", "2026-12-31", 1)).toBe("2027-01-31");
    expect(shiftPeriod("month", "2026-10-31", 1)).toBe("2026-11-30");
  });
  it("moves a week by seven days", () => {
    expect(shiftPeriod("week", "2026-12-28", 1)).toBe("2027-01-04");
    expect(shiftPeriod("week", "2026-01-03", -1)).toBe("2025-12-27");
  });
  it("stays inside the supported years", () => {
    expect(shiftPeriod("month", MAX_DATE, 1)).toBe(MAX_DATE);
    expect(shiftPeriod("week", MIN_DATE, -1)).toBe(MIN_DATE);
  });
});

describe("periodLabel", () => {
  it("names the month", () => {
    expect(periodLabel("month", "2026-12-22")).toBe("December 2026");
    expect(periodLabel("month", "2028-02-29")).toBe("February 2028");
  });
  it("names the week, shortening what repeats", () => {
    expect(periodLabel("week", "2026-12-22")).toBe("Dec 21 – 27, 2026");
    expect(periodLabel("week", "2026-12-02")).toBe("Nov 30 – Dec 6, 2026");
    expect(periodLabel("week", "2026-12-31")).toBe("Dec 28, 2026 – Jan 3, 2027");
  });
  it("names a whole date for a screen reader", () => {
    expect(fullDateLabel("2026-12-05")).toBe("Saturday, December 5, 2026");
    expect(fullDateLabel("2028-02-29")).toBe("Tuesday, February 29, 2028");
  });
});

describe("periodRange", () => {
  it("is the whole grid for a month, outside days included", () => {
    expect(periodRange("month", "2026-12-15")).toEqual({ from: "2026-11-30", to: "2027-01-03" });
  });
  it("is the seven days of a week", () => {
    expect(periodRange("week", "2026-12-22")).toEqual({ from: "2026-12-21", to: "2026-12-27" });
  });
});

describe("calendarHref", () => {
  it("writes the view and date", () => {
    expect(calendarHref("week", "2026-12-22")).toBe("/calendar?view=week&date=2026-12-22");
    expect(calendarHref("month")).toBe("/calendar?view=month");
  });
});

describe("dayItems", () => {
  const item = (id: string, due_date: string, due_time: string | null, priority: "high" | "low" | null = null) => ({ id, due_date, due_time, priority });
  it("groups by due date and orders timed items first, by time, then list order", () => {
    const list = [
      item("a", "2026-12-22", null, "high"),
      item("b", "2026-12-22", "14:00"),
      item("c", "2026-12-22", "09:30"),
      item("d", "2026-12-22", null),
      item("e", "2026-12-23", null),
    ];
    const by = dayItems(list);
    expect((by.get("2026-12-22") ?? []).map((i) => i.id)).toEqual(["c", "b", "a", "d"]);
    expect((by.get("2026-12-23") ?? []).map((i) => i.id)).toEqual(["e"]);
    expect(by.get("2026-12-24")).toBeUndefined();
  });
  it("ignores items without a date", () => {
    const by = dayItems([{ id: "x", due_date: null, due_time: null, priority: null }]);
    expect(by.size).toBe(0);
  });
});
