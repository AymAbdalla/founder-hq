import { addDays, isTimeZone, todayIn } from "@/lib/dates";

// Days for the scratch pad's list. Pure, so the browser and the server say the same thing.
const zoneOf = (timeZone: string) => (isTimeZone(timeZone) ? timeZone : "UTC");

// The calendar day ('YYYY-MM-DD') a moment falls on in the given zone.
export const dayOf = (iso: string, timeZone: string): string => todayIn(timeZone, new Date(iso));

// "Today", "Yesterday", then "Tue, Dec 22", with the year when it is not this year.
export function dayLabel(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: sameYear ? undefined : "numeric", timeZone: "UTC" });
}

// When a note was last edited: the time if that was today, else the date.
export function editedLabel(iso: string, timeZone: string, today: string): string {
  const zone = zoneOf(timeZone);
  const day = dayOf(iso, zone);
  if (day === today) return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }).replace(/\u202f/g, " ");
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric", timeZone: zone });
}

// Notes under the day they were last edited, newest day first. The order inside a day is kept.
export function groupByDay<T extends { updated_at: string }>(notes: T[], timeZone: string): { day: string; notes: T[] }[] {
  const days = new Map<string, T[]>();
  for (const note of notes) {
    const day = dayOf(note.updated_at, timeZone);
    days.set(day, [...(days.get(day) ?? []), note]);
  }
  return [...days.entries()].sort(([a], [b]) => (a < b ? 1 : -1)).map(([day, list]) => ({ day, notes: list }));
}
