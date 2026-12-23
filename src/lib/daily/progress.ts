import { addDays } from "@/lib/dates";

// Daily: the day number of a challenge is worked out here, every time, from its start date, its
// must-dos, the ticks and the pauses. It is never stored, so fixing yesterday's ticks puts the
// count back. Pure on purpose: no server imports, no clock. Give it today's date (YYYY-MM-DD) in
// the challenge's own time zone.

export type ProgressChallenge = {
  length_days: number;
  start_date: string;
  tracked_from: string; // the later of the start date and the day the challenge was added
  ended_on: string | null;
};
export type ProgressMustDo = { id: string; added_on: string; removed_on: string | null };
export type ProgressTick = { must_do_id: string; day: string };
export type ProgressPause = { start_day: string; end_day: string | null };

export type Outcome = "reset" | "completed" | "ended";
export type Attempt = { startDay: string; endDay: string; days: number; outcome: Outcome };
export type Status = "upcoming" | "active" | "paused" | "completed" | "ended";
export type YesterdayState = {
  day: string;
  total: number;
  done: number;
  missing: string[]; // ids of the must-dos required yesterday and not ticked
  paused: boolean;
  fixable: boolean; // yesterday counts for something and can still be changed
};
export type Progress = {
  status: Status;
  dayNumber: number | null; // today's day, while the challenge is running
  daysDone: number; // finished days in the attempt that is running (or ran last)
  today: { done: number; total: number };
  yesterday: YesterdayState | null;
  resetFromYesterday: boolean; // the latest attempt ended because of yesterday
  attempts: Attempt[]; // past attempts, oldest first
  currentStart: string | null; // first day of the attempt that is running now
  completedOn: string | null;
  pausedSince: string | null;
};

export function isRequired(mustDo: ProgressMustDo, day: string): boolean {
  return mustDo.added_on <= day && (mustDo.removed_on === null || mustDo.removed_on > day);
}

function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function paused(pauses: ProgressPause[], day: string): boolean {
  return pauses.some((p) => p.start_day <= day && (p.end_day === null || p.end_day >= day));
}

// A start date so far back that every day of the challenge is already over is refused.
export function startDateProblem(input: { start_date: string; length_days: number; today: string }): string | null {
  if (dayDiff(input.start_date, input.today) >= input.length_days) {
    return "That start date is so far back that the challenge would already be finished. Pick a later start date.";
  }
  return null;
}

// Whether a tick for `day` may be changed: only today and yesterday, only from the day tracking
// began, and only where the must-do was required. Returns a plain-words problem, or null.
export function canChangeTick(input: { day: string; today: string; trackedFrom: string; mustDo: ProgressMustDo }): string | null {
  const { day, today, trackedFrom, mustDo } = input;
  if (day !== today && day !== addDays(today, -1)) return "Only today and yesterday can be changed.";
  if (day < trackedFrom) return "That day is from before this challenge was added.";
  if (!isRequired(mustDo, day)) return "That must-do wasn't part of the challenge on that day.";
  return null;
}

export function computeProgress(input: {
  challenge: ProgressChallenge;
  mustDos: ProgressMustDo[];
  ticks: ProgressTick[];
  pauses: ProgressPause[];
  today: string;
}): Progress {
  const { challenge, mustDos, pauses, today } = input;
  const length = challenge.length_days;
  const ticked = new Set(input.ticks.map((t) => `${t.must_do_id}|${t.day}`));
  const yesterdayDay = addDays(today, -1);

  const attempts: Attempt[] = [];
  let count = Math.max(0, dayDiff(challenge.start_date, challenge.tracked_from));
  let attemptStart = challenge.start_date;
  let completedOn: string | null = null;
  let lastResetDay: string | null = null;

  const result = (status: Status, extra: Partial<Progress> = {}): Progress => ({
    status,
    dayNumber: null,
    daysDone: count,
    today: { done: 0, total: 0 },
    yesterday: null,
    resetFromYesterday: lastResetDay === yesterdayDay,
    attempts,
    currentStart: null,
    completedOn,
    pausedSince: null,
    ...extra,
  });

  if (today < challenge.start_date && challenge.ended_on === null) return result("upcoming", { resetFromYesterday: false });

  // Already finished before tracking began (a start date refused elsewhere; handled calmly here).
  if (count >= length) {
    completedOn = addDays(challenge.start_date, length - 1);
    attempts.push({ startDay: challenge.start_date, endDay: completedOn, days: length, outcome: "completed" });
    return result("completed", { resetFromYesterday: false });
  }

  // Walk the days that are over: from the day tracking began to yesterday (or the day before
  // the person ended it).
  const lastDay = challenge.ended_on !== null && challenge.ended_on <= today ? addDays(challenge.ended_on, -1) : yesterdayDay;
  for (let day = challenge.tracked_from; day <= lastDay; day = addDays(day, 1)) {
    if (paused(pauses, day)) continue;
    const required = mustDos.filter((m) => isRequired(m, day));
    if (required.length === 0) continue;
    if (required.every((m) => ticked.has(`${m.id}|${day}`))) {
      count += 1;
      if (count >= length) {
        completedOn = day;
        attempts.push({ startDay: attemptStart, endDay: day, days: count, outcome: "completed" });
        return result("completed", { resetFromYesterday: false });
      }
    } else {
      attempts.push({ startDay: attemptStart, endDay: day, days: count, outcome: "reset" });
      lastResetDay = day;
      count = 0;
      attemptStart = addDays(day, 1);
    }
  }

  if (challenge.ended_on !== null && challenge.ended_on <= today) {
    attempts.push({ startDay: attemptStart, endDay: challenge.ended_on, days: count, outcome: "ended" });
    return result("ended", { resetFromYesterday: false });
  }

  // Yesterday, for the "you can still fix it" note.
  let yesterday: YesterdayState | null = null;
  if (yesterdayDay >= challenge.tracked_from && yesterdayDay >= challenge.start_date) {
    const required = mustDos.filter((m) => isRequired(m, yesterdayDay));
    const missing = required.filter((m) => !ticked.has(`${m.id}|${yesterdayDay}`)).map((m) => m.id);
    const wasPaused = paused(pauses, yesterdayDay);
    yesterday = {
      day: yesterdayDay,
      total: required.length,
      done: required.length - missing.length,
      missing: wasPaused ? [] : missing,
      paused: wasPaused,
      fixable: !wasPaused && required.length > 0,
    };
  }

  const requiredToday = mustDos.filter((m) => isRequired(m, today));
  const doneToday = requiredToday.filter((m) => ticked.has(`${m.id}|${today}`)).length;
  const base = { yesterday, resetFromYesterday: lastResetDay === yesterdayDay, currentStart: attemptStart };

  if (paused(pauses, today)) {
    const open = pauses.filter((p) => p.start_day <= today && (p.end_day === null || p.end_day >= today));
    const since = open.map((p) => p.start_day).sort()[0] ?? null;
    return result("paused", { ...base, pausedSince: since, today: { done: doneToday, total: requiredToday.length } });
  }

  // Today is not over, so it is never a miss. It only completes the challenge when every must-do
  // is ticked and it is the last day.
  if (requiredToday.length > 0 && doneToday === requiredToday.length && count + 1 >= length) {
    completedOn = today;
    attempts.push({ startDay: attemptStart, endDay: today, days: length, outcome: "completed" });
    return result("completed", { yesterday, resetFromYesterday: false, today: { done: doneToday, total: requiredToday.length } });
  }

  return result("active", { ...base, dayNumber: count + 1, today: { done: doneToday, total: requiredToday.length } });
}
