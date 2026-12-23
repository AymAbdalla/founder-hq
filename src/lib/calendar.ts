// Pure helpers for the calendar page. Dates are plain 'YYYY-MM-DD' text and all the maths is
// done in UTC on those, so the result never depends on the server's or the browser's zone.
// "Today" comes from the account's time zone and is passed in by the page.
import { addDays, isDateString } from "@/lib/dates";

export type CalendarView = "3day" | "week";
export const CALENDAR_VIEWS: readonly CalendarView[] = ["3day", "week"];
export const VIEW_LABEL: Record<CalendarView, string> = { "3day": "3 days", week: "Week" };

// Cookies kept on the device (plain, like the theme and the sort order). One remembers the view
// the person chose; the other says whether the screen is phone-width, so a first visit can pick
// 3 days on a phone and a week on a computer on the server, with no flicker.
export const VIEW_COOKIE = "hq-cal-view";
export const NARROW_COOKIE = "hq-narrow";
export const NARROW_QUERY = "(max-width: 760px)";

// The years the calendar will show. Keeps the date maths well inside what Date can hold.
export const MIN_DATE = "1970-01-01";
export const MAX_DATE = "2100-12-31";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Raw = string | string[] | undefined;
const first = (raw: Raw) => (Array.isArray(raw) ? raw[0] : raw);

// Only the exact names count. "month", "" or anything else is nothing, and the caller falls back.
export function parseView(raw: Raw): CalendarView | null {
  const value = first(raw);
  return value === "3day" || value === "week" ? value : null;
}

// The address wins, then the view saved on this device, then the screen: 3 days on a phone, a
// week on a computer. Only the exact cookie values count.
export function chooseView(input: { param: Raw; saved: string | undefined; narrow: string | undefined }): CalendarView {
  return parseView(input.param) ?? parseView(input.saved) ?? (input.narrow === "1" ? "3day" : "week");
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
const weekdayIndex = (date: string) => {
  const { y, m, d } = parts(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

// Weeks start on Monday.
export function weekStart(date: string): string {
  return addDays(date, -((weekdayIndex(date) + 6) % 7));
}

export function weekDays(date: string): string[] {
  const start = weekStart(date);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

// The days a view shows: the date and the two after it, or the Monday-to-Sunday week around it.
export function periodDays(view: CalendarView, date: string): string[] {
  return view === "week" ? weekDays(date) : [date, addDays(date, 1), addDays(date, 2)];
}

// Previous (-1) or next (+1) period: 3 days or 7 days.
export function shiftPeriod(view: CalendarView, date: string, step: -1 | 1): string {
  return clampDate(addDays(date, step * (view === "week" ? 7 : 3)));
}

// A day earlier (-1) or later (+1), or null when that would leave the supported years.
export function stepDate(date: string, step: -1 | 1): string | null {
  const next = addDays(date, step);
  return next < MIN_DATE || next > MAX_DATE ? null : next;
}

export function periodRange(view: CalendarView, date: string): { from: string; to: string } {
  const days = periodDays(view, date);
  return { from: days[0], to: days[days.length - 1] };
}

const short = (date: string) => `${MONTHS[parts(date).m - 1].slice(0, 3)} ${parts(date).d}`;

// "Dec 21 – 27, 2026", "Nov 30 – Dec 6, 2026", "Dec 28, 2026 – Jan 3, 2027".
export function periodLabel(view: CalendarView, date: string): string {
  const days = periodDays(view, date);
  const last = days[days.length - 1];
  const [a, b] = [parts(days[0]), parts(last)];
  if (a.y !== b.y) return `${short(days[0])}, ${a.y} – ${short(last)}, ${b.y}`;
  if (a.m !== b.m) return `${short(days[0])} – ${short(last)}, ${b.y}`;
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

// The address of a calendar page. Without a date the page opens on today.
export function calendarHref(view: CalendarView, date?: string): string {
  return `/calendar?view=${view}${date ? `&date=${date}` : ""}`;
}

// "Thursday, December 24": what a screen reader hears after a move.
export function moveAnnouncement(title: string, date: string): string {
  const { m, d } = parts(date);
  return `Moved ${title} to ${weekdayName(date)}, ${MONTHS[m - 1]} ${d}`;
}

// "Due Dec 18" on an overdue block; the year only when it is not the current one.
export function dueOnLabel(date: string, today: string): string {
  return parts(date).y === parts(today).y ? `Due ${short(date)}` : `Due ${short(date)}, ${parts(date).y}`;
}

type Dated = { due_date: string | null; due_time: string | null };

// Groups by day. Within a day timed entries come first, by time, then the rest keep list order.
function groupByDay<T>(list: T[], dateOf: (t: T) => string | null, timeOf: (t: T) => string | null): Map<string, T[]> {
  const byDay = new Map<string, T[]>();
  for (const entry of list) {
    const date = dateOf(entry);
    if (!date) continue;
    const day = byDay.get(date);
    if (day) day.push(entry);
    else byDay.set(date, [entry]);
  }
  for (const [date, day] of byDay) {
    const timed = day.filter((i) => timeOf(i)).sort((a, b) => (timeOf(a) ?? "").localeCompare(timeOf(b) ?? ""));
    byDay.set(date, [...timed, ...day.filter((i) => !timeOf(i))]);
  }
  return byDay;
}

// Items by due date. `list` arrives in list order.
export function dayItems<T extends Dated>(list: T[]): Map<string, T[]> {
  return groupByDay(list, (i) => i.due_date, (i) => i.due_time);
}

type Placed = { date: string; time: string | null; done: boolean };

// Where each block goes. An open block due before today sits once in the overdue group (oldest
// first) and not under its old day. Everything else sits under its day if that day is shown;
// a done block keeps the day it was due. Blocks outside the shown days are left out.
export function splitCalendar<T extends Placed>(cards: T[], days: string[], today: string): { overdue: T[]; byDay: Map<string, T[]> } {
  const shown = new Set(days);
  const overdue = cards.filter((c) => !c.done && c.date < today);
  const order = (a: T, b: T) => a.date.localeCompare(b.date) || (a.time ?? "~").localeCompare(b.time ?? "~");
  const rest = cards.filter((c) => (c.done || c.date >= today) && shown.has(c.date));
  return { overdue: overdue.sort(order), byDay: groupByDay(rest, (c) => c.date, (c) => c.time) };
}
