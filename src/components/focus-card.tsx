import { focusToday } from "@/lib/focus/data";
import type { FocusTotals } from "@/lib/focus/input";
import { hoursAgo } from "@/lib/time-zone";

// Loading never throws: a failure means "draw nothing".
async function load(zone: string, today: string): Promise<FocusTotals | null> {
  try {
    // A day is never longer than 25 hours, so 26 hours back covers all of today.
    return await focusToday(hoursAgo(26), zone, today);
  } catch {
    return null;
  }
}

// The Focus today tile on Today (plan docs/plans/focus-timer.md, slice 67): the minutes of
// focus logged today and how many rounds ran their whole planned time. If the log can't be
// read it draws nothing.
export async function FocusCard({ zone, today }: { zone: string; today: string }): Promise<React.ReactNode> {
  const totals = await load(zone, today);
  if (totals === null) return null;
  return (
    <section className="dcard fcard" aria-label="Focus today">
      <span className="dcard-title">Focus today</span>
      {totals.minutes === 0 ? (
        <span className="dcard-empty">No focus yet today.</span>
      ) : (
        <span className="dcard-line">
          <span className="dcard-name">{totals.minutes} min</span>
          <span className="dcard-detail">{totals.rounds === 0 ? "no full round yet" : `${totals.rounds} ${totals.rounds === 1 ? "round" : "rounds"}`}</span>
        </span>
      )}
    </section>
  );
}
