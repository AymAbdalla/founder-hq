// Pure helpers for the calendar page. Dates are plain 'YYYY-MM-DD' text and all the maths is
// done in UTC on those, so the result never depends on the server's or the browser's zone.
// "Today" comes from the account's time zone and is passed in by the page.
import { addDays, isDateString } from "@/lib/dates";

export type CalendarView = "month" | "week";

// The years the calendar will show. Keeps the date maths well inside what Date can hold.
export const MIN_DATE = "1970-01-01";
export const MAX_DATE = "2100-12-31";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Raw = string | string[] | undefined;
const first = (raw: Raw) => (Array.isArray(raw) ? raw[0] : raw);

export function parseView(raw: Raw): CalendarView {
  return first(raw) === "week" ? "week" : "month";
}

export function clampDate(date: string): string {
  return date < MIN_DATE ? MIN_DATE : date > MAX_DATE ? MAX_DATE : date;
}

// A real date in the address is used (inside the supported years); anything else is `fallback`.
export function parseDate(raw: Raw, fallback: string): string {
  const value = first(raw);
  return isDateString(value) ? clampDate(value) : fallback;
}

const parts = (date: string) => ({ y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)), d: Number(date.slice(8, 10)) });
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${String(y).padStart(4, "0")}-${pad(m)}-${pad(d)}`;
const weekdayIndex = (date: string) => {
  const { y, m, d } = parts(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

export function daysInMonth(date: string): number {
  const { y, m } = parts(date);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// Weeks start on Monday.
export function weekStart(date: string): string {
  return addDays(date, -((weekdayIndex(date) + 6) % 7));
}

export function weekDays(date: string): string[] {
  const start = weekStart(date);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

// The month as whole weeks (Monday to Sunday), including the days of the neighbouring months
// that fill the first and last week.
export function monthWeeks(date: string): string[][] {
  const { y, m } = parts(date);
  const first = iso(y, m, 1);
  const last = iso(y, m, daysInMonth(date));
  const weeks: string[][] = [];
  for (let start = weekStart(first); start <= last; start = addDays(start, 7)) {
    weeks.push(weekDays(start));
  }
  return weeks;
}

// Previous (-1) or next (+1) period. A month keeps the day number, or the new month's last day.
export function shiftPeriod(view: CalendarView, date: string, step: -1 | 1): string {
  if (view === "week") return clampDate(addDays(date, step * 7));
  const { y, m, d } = parts(date);
  const index = y * 12 + (m - 1) + step;
  const ny = Math.floor(index / 12);
  const nm = (index % 12) + 1;
  const probe = iso(ny, nm, 1);
  return clampDate(iso(ny, nm, Math.min(d, daysInMonth(probe))));
}

// Every date the page shows: for a month that is the whole grid, so the neighbouring days' items show too.
export function periodRange(view: CalendarView, date: string): { from: string; to: string } {
  if (view === "week") {
    const days = weekDays(date);
    return { from: days[0], to: days[6] };
  }
  const weeks = monthWeeks(date);
  return { from: weeks[0][0], to: weeks[weeks.length - 1][6] };
}

const short = (date: string) => `${MONTHS[parts(date).m - 1].slice(0, 3)} ${parts(date).d}`;

// "December 2026", "Dec 21 – 27, 2026", "Nov 30 – Dec 6, 2026", "Dec 28, 2026 – Jan 3, 2027".
export function periodLabel(view: CalendarView, date: string): string {
  if (view === "month") {
    const { y, m } = parts(date);
    return `${MONTHS[m - 1]} ${y}`;
  }
  const days = weekDays(date);
  const [a, b] = [parts(days[0]), parts(days[6])];
  if (a.y !== b.y) return `${short(days[0])}, ${a.y} – ${short(days[6])}, ${b.y}`;
  if (a.m !== b.m) return `${short(days[0])} – ${short(days[6])}, ${b.y}`;
  return `${short(days[0])} – ${b.d}, ${b.y}`;
}

// "Saturday, December 5, 2026": the whole date, for headings and for a screen reader.
export function fullDateLabel(date: string): string {
  const { y, m, d } = parts(date);
  return `${WEEKDAYS[weekdayIndex(date)]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}

export function weekdayName(date: string): string {
  return WEEKDAYS[weekdayIndex(date)];
}

// "Wed, Mar 12": the short heading of a day column.
export function shortDayLabel(date: string): string {
  return `${weekdayName(date).slice(0, 3)}, ${short(date)}`;
}

export const dayNumber = (date: string) => parts(date).d;
export const monthOf = (date: string) => parts(date).m;

// The address of a calendar page. Without a date the page opens on today.
export function calendarHref(view: CalendarView, date?: string): string {
  return `/calendar?view=${view}${date ? `&date=${date}` : ""}`;
}

type Dated = { due_date: string | null; due_time: string | null };

// Items by due date. `list` arrives in list order; within a day timed items come first, by
// time, then the rest keep that order.
export function dayItems<T extends Dated>(list: T[]): Map<string, T[]> {
  const byDay = new Map<string, T[]>();
  for (const item of list) {
    if (!item.due_date) continue;
    const day = byDay.get(item.due_date);
    if (day) day.push(item);
    else byDay.set(item.due_date, [item]);
  }
  for (const [date, day] of byDay) {
    const timed = day.filter((i) => i.due_time).sort((a, b) => (a.due_time ?? "").localeCompare(b.due_time ?? ""));
    byDay.set(date, [...timed, ...day.filter((i) => !i.due_time)]);
  }
  return byDay;
}
