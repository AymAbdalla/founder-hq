import { todayIn } from "@/lib/dates";
import { FOCUS_RANGE, ROUND_MAX_MINUTES, isFocusId, type FocusRound, type RoundEnd } from "./timer";

// What the server accepts from a browser as one finished round of focus, and how a day's
// rounds add up. A browser's clock and storage are not trusted: every field is checked, and a
// round cannot claim more minutes than passed between its start and its end.

const MIN = 60_000;
const ENDS: readonly RoundEnd[] = ["break", "stopped", "no_answer"];
// A round may arrive late (the connection was lost), but not from the future or from long ago.
const AHEAD_MS = 5 * MIN;
const KEPT_MS = 7 * 24 * 60 * MIN;

export function parseRound(raw: unknown, now: number): FocusRound | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const v = raw as Record<string, unknown>;
  const whole = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x);
  if (!isFocusId(v.id) || !(v.itemId === null || isFocusId(v.itemId))) return null;
  if (!whole(v.startedAt) || !whole(v.endedAt) || !whole(v.planned) || !whole(v.minutes)) return null;
  if (!ENDS.includes(v.ended as RoundEnd)) return null;
  const ended = v.ended as RoundEnd;
  if (v.planned < FOCUS_RANGE.min || v.planned > FOCUS_RANGE.max) return null;
  if (v.minutes < 1 || v.minutes > ROUND_MAX_MINUTES) return null;
  if (v.endedAt <= v.startedAt || v.endedAt > now + AHEAD_MS || v.endedAt < now - KEPT_MS) return null;
  // A minute of slack for rounding; a pause only ever makes the minutes fewer.
  if (v.minutes > Math.floor((v.endedAt - v.startedAt) / MIN) + 1) return null;
  if (ended !== "stopped" && v.minutes < v.planned) return null;
  return { id: v.id, itemId: v.itemId, startedAt: v.startedAt, endedAt: v.endedAt, planned: v.planned, minutes: v.minutes, ended };
}

export type FocusTotals = { minutes: number; rounds: number };
// Today's focus: the minutes of every round that ended today in the person's time zone, and
// how many of those rounds ran their whole planned time.
export function focusTotals(rows: readonly { ended_at: string; focus_minutes: number; planned_minutes: number }[], zone: string, today: string): FocusTotals {
  let minutes = 0;
  let rounds = 0;
  for (const row of rows) {
    if (todayIn(zone, new Date(row.ended_at)) !== today) continue;
    minutes += row.focus_minutes;
    if (row.focus_minutes >= row.planned_minutes) rounds += 1;
  }
  return { minutes, rounds };
}
