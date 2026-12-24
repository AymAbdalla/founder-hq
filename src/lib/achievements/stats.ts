import { addDays, todayIn } from "@/lib/dates";
import { ACHIEVEMENTS, FAMILIES, type Achievement, type Family, type FamilyId } from "./catalog";

// Works out which achievements are earned from what the account already holds. Pure: no
// database, no clock. Nothing is stored, so deleting the items behind a badge takes it back.
// Days are calendar days in the person's own time zone.

export type StatsInput = {
  items: { id: string; project_id: string | null; kind: string; priority: string | null; due_date: string | null; done_at: string | null; created_at: string }[];
  projects: { id: string; created_at: string }[];
  ticks: { day: string }[];
  // The most full days finished in one run of any challenge.
  challengeBest: number;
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
    challenge: { value: Math.max(0, Math.floor(input.challengeBest)), reachedOn: () => null },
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

// The longest run of full days in one challenge, counting only days that were really ticked.
// A challenge added with a start date in the past is credited the days before it was added;
// those were never judged, so they are taken off the run they sit in (the first one). A run
// that later ended in a reset still counts for the days it lasted.
export function bestChallengeRun(input: { startDate: string; trackedFrom: string; attempts: { days: number; outcome: string }[]; daysDone: number }): number {
  const credit = Math.max(0, Math.round((Date.parse(`${input.trackedFrom}T00:00:00Z`) - Date.parse(`${input.startDate}T00:00:00Z`)) / 86_400_000)) || 0;
  const { attempts, daysDone } = input;
  // The run still going is the first run when nothing has closed yet; when the only closed
  // run was not a reset (completed or ended), daysDone repeats that same first run.
  const currentIsFirst = attempts.length === 0 || (attempts.length === 1 && attempts[0].outcome !== "reset");
  const runs = [...attempts.map((a, n) => a.days - (n === 0 ? credit : 0)), daysDone - (currentIsFirst ? credit : 0)];
  return Math.max(0, ...runs);
}

