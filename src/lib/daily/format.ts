// Words for Daily, in one place so the screen, the card and the tests agree. Pure.
import type { Attempt, Progress } from "./progress";

export function shortDate(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

// "Dec 2 – Dec 9 · reached day 8 · reset"
export function attemptText(attempt: Attempt, length: number): string {
  const span = `${shortDate(attempt.startDay)} – ${shortDate(attempt.endDay)}`;
  if (attempt.outcome === "reset") return `${span} · reached day ${attempt.days + 1} · reset`;
  if (attempt.outcome === "completed") return `${span} · all ${length} days · completed`;
  return `${span} · ${plural(attempt.days, "day")} done · ended`;
}

// True when the challenge is on day 1 because an earlier attempt reset.
export function startedAgain(progress: Progress): boolean {
  return progress.dayNumber === 1 && progress.attempts.some((a) => a.outcome === "reset");
}

// "Day 5 of 30", "Day 1 again", "Paused", "Starts Dec 30", "Completed", "Ended".
export function dayText(progress: Progress, length: number, startDate: string): string {
  switch (progress.status) {
    case "active":
      return startedAgain(progress) ? "Day 1 again" : `Day ${progress.dayNumber} of ${length}`;
    case "paused":
      return "Paused";
    case "upcoming":
      return `Starts ${shortDate(startDate)}`;
    case "completed":
      return "Completed";
    case "ended":
      return "Ended";
  }
}

// "2 of 4 done today", or nothing when there are no must-dos.
export function todayText(progress: Progress): string {
  return progress.today.total === 0 ? "No must-dos yet" : `${progress.today.done} of ${progress.today.total} done today`;
}

export function missingText(n: number): string {
  return `Yesterday is missing ${plural(n, "must-do")}. You can still fix it until midnight.`;
}
