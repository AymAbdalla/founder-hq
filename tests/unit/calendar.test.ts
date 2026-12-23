import { describe, expect, it } from "vitest";
import {
  MAX_DATE,
  MIN_DATE,
  calendarHref,
  chooseView,
  clampDate,
  dayItems,
  dueOnLabel,
  fullDateLabel,
  moveAnnouncement,
  parseDate,
  parseView,
  periodDays,
  periodLabel,
  periodRange,
  shiftPeriod,
  splitCalendar,
  stepDate,
  weekDays,
  weekStart,
} from "@/lib/calendar";

describe("parseView and parseDate", () => {
  it("accepts the two views and gives nothing for anything else, month included", () => {
    expect(parseView("week")).toBe("week");
    expect(parseView("3day")).toBe("3day");
    expect(parseView("month")).toBeNull();
    expect(parseView("year")).toBeNull();
    expect(parseView("")).toBeNull();
    expect(parseView(undefined)).toBeNull();
    expect(parseView(["week", "3day"])).toBe("week");
  });
  it("picks a view: the address first, then the saved choice, then the screen", () => {
    expect(chooseView({ param: "week", saved: "3day", narrow: "1" })).toBe("week");
    expect(chooseView({ param: "3day", saved: "week", narrow: "0" })).toBe("3day");
    expect(chooseView({ param: "month", saved: "3day", narrow: "0" })).toBe("3day");
    expect(chooseView({ param: undefined, saved: "week", narrow: "1" })).toBe("week");
    expect(chooseView({ param: undefined, saved: "junk", narrow: "1" })).toBe("3day");
    expect(chooseView({ param: undefined, saved: undefined, narrow: "1" })).toBe("3day");
    expect(chooseView({ param: undefined, saved: undefined, narrow: "0" })).toBe("week");
    expect(chooseView({ param: undefined, saved: undefined, narrow: undefined })).toBe("week");
    expect(chooseView({ param: undefined, saved: undefined, narrow: "yes" })).toBe("week");
    expect(chooseView({ param: undefined, saved: undefined, narrow: "true" })).toBe("week");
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

describe("periodDays", () => {
  it("is the date and the two days after it for 3 days", () => {
    expect(periodDays("3day", "2026-12-30")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
  it("is Monday to Sunday for a week", () => {
    expect(periodDays("week", "2026-12-24")).toEqual(weekDays("2026-12-24"));
    expect(periodDays("week", "2026-12-24")[0]).toBe("2026-12-21");
  });
});

describe("shiftPeriod", () => {
  it("moves 3 days for the 3-day view", () => {
    expect(shiftPeriod("3day", "2026-12-22", 1)).toBe("2026-12-25");
    expect(shiftPeriod("3day", "2026-01-02", -1)).toBe("2025-12-30");
  });
  it("moves a week by seven days", () => {
    expect(shiftPeriod("week", "2026-12-28", 1)).toBe("2027-01-04");
    expect(shiftPeriod("week", "2026-01-03", -1)).toBe("2025-12-27");
  });
  it("stays inside the supported years", () => {
    expect(shiftPeriod("3day", MAX_DATE, 1)).toBe(MAX_DATE);
    expect(shiftPeriod("week", MIN_DATE, -1)).toBe(MIN_DATE);
  });
});

describe("stepDate", () => {
  it("moves one day either way and stays inside the supported years", () => {
    expect(stepDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(stepDate("2026-03-01", -1)).toBe("2026-02-28");
    expect(stepDate(MAX_DATE, 1)).toBeNull();
    expect(stepDate(MIN_DATE, -1)).toBeNull();
  });
});

describe("periodLabel", () => {
  it("names the 3 days, shortening what repeats", () => {
    expect(periodLabel("3day", "2026-12-22")).toBe("Dec 22 – 24, 2026");
    expect(periodLabel("3day", "2026-11-29")).toBe("Nov 29 – Dec 1, 2026");
    expect(periodLabel("3day", "2026-12-31")).toBe("Dec 31, 2026 – Jan 2, 2027");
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
  it("is the three days", () => {
    expect(periodRange("3day", "2026-12-22")).toEqual({ from: "2026-12-22", to: "2026-12-24" });
  });
  it("is the seven days of a week", () => {
    expect(periodRange("week", "2026-12-22")).toEqual({ from: "2026-12-21", to: "2026-12-27" });
  });
});

describe("calendarHref", () => {
  it("writes the view and date", () => {
    expect(calendarHref("week", "2026-12-22")).toBe("/calendar?view=week&date=2026-12-22");
    expect(calendarHref("3day")).toBe("/calendar?view=3day");
  });
});

describe("words for a move", () => {
  it("announces the title and the day", () => {
    expect(moveAnnouncement("Ship the menu", "2026-12-24")).toBe("Moved Ship the menu to Thursday, December 24");
  });
  it("says when an overdue task was due, with the year only when it is not this year", () => {
    expect(dueOnLabel("2026-12-18", "2026-12-22")).toBe("Due Dec 18");
    expect(dueOnLabel("2025-12-18", "2026-12-22")).toBe("Due Dec 18, 2025");
  });
});

describe("splitCalendar", () => {
  const card = (id: string, date: string, done = false) => ({ id, date, time: null as string | null, done });
  const days = ["2026-12-22", "2026-12-23", "2026-12-24"];
  const today = "2026-12-22";
  it("puts every open late card in the overdue group, once, and not under its day", () => {
    const cards = [card("late", "2026-12-18"), card("lateInPeriod", "2026-12-21"), card("now", "2026-12-22"), card("soon", "2026-12-24")];
    const out = splitCalendar(cards, [...days], today);
    expect(out.overdue.map((c) => c.id)).toEqual(["late", "lateInPeriod"]);
    expect(out.byDay.get("2026-12-22")?.map((c) => c.id)).toEqual(["now"]);
    expect(out.byDay.get("2026-12-24")?.map((c) => c.id)).toEqual(["soon"]);
  });
  it("keeps a done late card under its day, and never lists it as overdue", () => {
    const week = ["2026-12-21", ...days];
    const out = splitCalendar([card("doneLate", "2026-12-21", true), card("doneOld", "2026-12-01", true)], week, today);
    expect(out.overdue).toEqual([]);
    expect(out.byDay.get("2026-12-21")?.map((c) => c.id)).toEqual(["doneLate"]);
    expect(out.byDay.has("2026-12-01")).toBe(false);
  });
  it("lists the oldest overdue first and ignores cards outside the shown days", () => {
    const out = splitCalendar([card("b", "2026-12-20"), card("a", "2026-12-10"), card("far", "2027-02-01")], days, today);
    expect(out.overdue.map((c) => c.id)).toEqual(["a", "b"]);
    expect([...out.byDay.values()].flat()).toEqual([]);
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
