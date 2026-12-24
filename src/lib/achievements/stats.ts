import { isRequired, type ProgressChallenge, type ProgressMustDo, type ProgressPause, type ProgressTick } from "@/lib/daily/progress";
import { addDays, todayIn } from "@/lib/dates";
import { ACHIEVEMENTS, FAMILIES, type Achievement, type Family, type FamilyId } from "./catalog";

// Works out which achievements are earned from what the account already holds. Pure: no
// database, no clock. Nothing is stored, so deleting the items behind a badge takes it back.
// Days are calendar days in the person's own time zone.

export type StatsInput = {
  items: { id: string; project_id: string | null; kind: string; priority: string | null; due_date: string | null; done_at: string | null; created_at: string }[];
  projects: { id: string; created_at: string }[];
  ticks: { day: string }[];
  // One entry per challenge, from challengeRunDays: the day its run first reached each length.
  challengeRuns: Map<number, string>[];
  timeZone: string;
};

// A count and, where it can be known, the day the count first reached a given number.
type Track = { value: number; reachedOn: (target: number) => string | null };

export type AchievementState = Achievement & { earned: boolean; value: number; earnedOn: string | null };
export type FamilyState = { family: Family; value: number; earned: number; items: AchievementState[]; next: AchievementState | null };
export type Achievements = {
  total: number;
  earned: number;
  families: FamilyState[];
  all: AchievementState[];
  latest: AchievementState[]; // earned ones with a known day, newest first
  closest: AchievementState | null; // the unearned one nearest its target
};

function dayOf(iso: string, timeZone: string): string | null {
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? null : todayIn(timeZone, t);
}

// A track from the days things happened on: the nth day, in order, is when the count reached n.
function counted(days: (string | null)[]): Track {
  const sorted = days.filter((d): d is string => d !== null).sort();
  return { value: sorted.length, reachedOn: (target) => sorted[target - 1] ?? null };
}

// A track from "first day the number reached n" entries, for counts that are a best-so-far.
function best(firstReached: Map<number, string>, value: number): Track {
  return {
    value,
    reachedOn: (target) => {
      let found: string | null = null;
      for (const [n, day] of firstReached) if (n >= target && (found === null || day < found)) found = day;
      return found;
    },
  };
}

function tracks(input: StatsInput): Record<FamilyId, Track> {
  const zone = input.timeZone;
  const done = input.items.flatMap((i) => {
    const day = i.done_at ? dayOf(i.done_at, zone) : null;
    return day ? [{ ...i, day }] : [];
  });
  const perDay = new Map<string, number>();
  for (const d of done) perDay.set(d.day, (perDay.get(d.day) ?? 0) + 1);
  const days = [...perDay.keys()].sort();

  // Longest run of days in a row, and the first day each run length was reached.
  const runFirst = new Map<number, string>();
  let run = 0;
  let longest = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && addDays(days[i - 1], 1) === days[i] ? run + 1 : 1;
    if (!runFirst.has(run)) runFirst.set(run, days[i]);
    longest = Math.max(longest, run);
  }

  // Busiest day: the first day that held each count.
  const busyFirst = new Map<number, string>();
  let busiest = 0;
  for (const day of days) {
    const n = perDay.get(day)!;
    for (let k = 1; k <= n; k++) if (!busyFirst.has(k)) busyFirst.set(k, day);
    busiest = Math.max(busiest, n);
  }

  // Most done in one project: the first day any project's running count reached each number.
  const depthFirst = new Map<number, string>();
  const perProject = new Map<string, number>();
  let deepest = 0;
  for (const d of [...done].filter((x) => x.project_id !== null).sort((a, b) => a.day.localeCompare(b.day))) {
    const n = (perProject.get(d.project_id!) ?? 0) + 1;
    perProject.set(d.project_id!, n);
    if (!depthFirst.has(n)) depthFirst.set(n, d.day);
    deepest = Math.max(deepest, n);
  }

  // Longest challenge run: across every challenge, the earliest day a run reached each length.
  const challengeFirst = new Map<number, string>();
  for (const runs of input.challengeRuns) {
    for (const [n, day] of runs) if (!challengeFirst.has(n) || day < challengeFirst.get(n)!) challengeFirst.set(n, day);
  }

  return {
    done: counted(done.map((d) => d.day)),
    days: counted(days),
    streak: best(runFirst, longest),
    high: counted(done.filter((d) => d.priority === "high").map((d) => d.day)),
    ontime: counted(done.filter((d) => d.due_date !== null && d.day <= d.due_date).map((d) => d.day)),
    busyday: best(busyFirst, busiest),
    ideas: counted(input.items.filter((i) => i.kind === "idea").map((i) => dayOf(i.created_at, zone))),
    features: counted(done.filter((d) => d.kind === "feature").map((d) => d.day)),
    reminders: counted(done.filter((d) => d.kind === "reminder").map((d) => d.day)),
    projects: counted(input.projects.map((p) => dayOf(p.created_at, zone))),
    depth: best(depthFirst, deepest),
    captured: counted(input.items.map((i) => dayOf(i.created_at, zone))),
    ticks: counted(input.ticks.map((t) => t.day)),
    challenge: best(challengeFirst, Math.max(0, ...challengeFirst.keys())),
  };
}

export function achievementsFor(input: StatsInput): Achievements {
  const byFamily = tracks(input);
  const families: FamilyState[] = FAMILIES.map((family) => {
    const track = byFamily[family.id];
    const items = ACHIEVEMENTS.filter((a) => a.family === family.id).map((a) => {
      const earned = track.value >= a.target;
      return { ...a, earned, value: track.value, earnedOn: earned ? track.reachedOn(a.target) : null };
    });
    return { family, value: track.value, earned: items.filter((a) => a.earned).length, items, next: items.find((a) => !a.earned) ?? null };
  });
  const all = families.flatMap((f) => f.items);
  const latest = all.filter((a) => a.earned && a.earnedOn !== null).sort((a, b) => b.earnedOn!.localeCompare(a.earnedOn!) || b.target - a.target);
  const nexts = families.flatMap((f) => (f.next ? [f.next] : []));
  const closest = nexts.reduce<AchievementState | null>((bestSoFar, a) => (bestSoFar === null || a.value / a.target > bestSoFar.value / bestSoFar.target ? a : bestSoFar), null);
  return { total: all.length, earned: all.filter((a) => a.earned).length, families, all, latest, closest: closest && closest.value > 0 ? closest : nexts[0] ?? null };
}

// For one challenge, the day its run of full days first reached each length. It walks the days
// the same way the Daily day number does (src/lib/daily/progress.ts): a day counts when every
// must-do required that day is ticked, a paused day is skipped, a missed day starts the run
// again at 0, and today only counts when it is the day that completes the challenge.
// Only ticked days are counted. A challenge added with a start date in the past is credited the
// days before it was added; those were never judged, so they move the finish line but are not
// part of the run. A run that later ended in a missed day keeps the lengths it reached.
export function challengeRunDays(input: {
  challenge: ProgressChallenge;
  mustDos: ProgressMustDo[];
  ticks: ProgressTick[];
  pauses: ProgressPause[];
  today: string; // today's date in the challenge's own time zone
}): Map<number, string> {
  const { challenge, mustDos, pauses, today } = input;
  const reached = new Map<number, string>();
  const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  const ended = challenge.ended_on !== null && challenge.ended_on <= today;
  if (today < challenge.start_date && !ended) return reached;

  // Days still to do before the challenge is complete, counted from the day tracking began.
  let credit = Math.max(0, days(challenge.start_date, challenge.tracked_from));
  if (!Number.isFinite(credit)) return reached;
  if (credit >= challenge.length_days) return reached;

  const ticked = new Set(input.ticks.map((t) => `${t.must_do_id}|${t.day}`));
  const isPaused = (day: string) => pauses.some((p) => p.start_day <= day && (p.end_day === null || p.end_day >= day));
  const isFull = (day: string) => {
    const required = mustDos.filter((m) => isRequired(m, day));
    return required.length === 0 ? null : required.every((m) => ticked.has(`${m.id}|${day}`));
  };

  let run = 0;
  const lastDay = ended ? addDays(challenge.ended_on!, -1) : addDays(today, -1);
  for (let day = challenge.tracked_from; day <= lastDay; day = addDays(day, 1)) {
    if (isPaused(day)) continue;
    const full = isFull(day);
    if (full === null) continue;
    if (full) {
      run += 1;
      if (!reached.has(run)) reached.set(run, day);
      if (credit + run >= challenge.length_days) return reached;
    } else {
      // A missed day also throws away the credited days: the next run starts from day 1.
      run = 0;
      credit = 0;
    }
  }

  // Today is not over, so it counts only as the day that completes the challenge.
  if (!ended && !isPaused(today) && today >= challenge.tracked_from && isFull(today) === true && credit + run + 1 >= challenge.length_days) {
    if (!reached.has(run + 1)) reached.set(run + 1, today);
  }
  return reached;
}
