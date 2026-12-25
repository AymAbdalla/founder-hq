import "server-only";
import { logEvent } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { focusTotals, type FocusTotals } from "./input";
import type { FocusRound } from "./timer";

// Thin database calls for the focus log (plan docs/plans/focus-timer.md, slice 67). They run
// as the signed-in user, so row-level security decides what is visible. Database text is never
// passed on.

// `again` says whether sending the same round later could work. `why` is "clock" when the round
// was refused for good because the browser's clock is far ahead.
export type LogResult = { ok: true } | { ok: false; again: boolean; why?: "clock" };

const SAME_ID = "23505";
const DEMO_FULL = "P0001";
// The task is gone or is not this account's: refused by the row rules or the link to items.
// The caller has already made sure someone is signed in, so a refusal here is about the task.
const NO_TASK = ["42501", "23503"];

export async function logRound(round: FocusRound): Promise<LogResult> {
  const db = await createSupabaseServerClient();
  const row = (itemId: string | null) => ({
    id: round.id,
    item_id: itemId,
    started_at: new Date(round.startedAt).toISOString(),
    ended_at: new Date(round.endedAt).toISOString(),
    planned_minutes: round.planned,
    focus_minutes: round.minutes,
    ended: round.ended,
  });
  let { error } = await db.from("focus_sessions").insert(row(round.itemId));
  // The task was deleted while the round ran: the time still counts, without the task.
  if (error && round.itemId && NO_TASK.includes(error.code ?? "")) ({ error } = await db.from("focus_sessions").insert(row(null)));
  // Already stored: another tab, or an earlier try whose answer was lost.
  if (!error || error.code === SAME_ID) return { ok: true };
  logEvent("focus_failed", { action: "log", code: error.code ?? "unknown" });
  return { ok: false, again: error.code !== DEMO_FULL && !NO_TASK.includes(error.code ?? "") };
}

// Rounds that ended at or after `since`, added up for `today` in the person's time zone.
// Null when they couldn't be read.
export async function focusToday(since: string, zone: string, today: string): Promise<FocusTotals | null> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("focus_sessions").select("ended_at, focus_minutes, planned_minutes").gte("ended_at", since).limit(1000);
  if (error) {
    logEvent("focus_failed", { action: "today", code: error.code ?? "unknown" });
    return null;
  }
  return focusTotals(data, zone, today);
}
