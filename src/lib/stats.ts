import { weekStart } from "@/lib/calendar";
import { addDays, todayIn } from "@/lib/dates";
import type { ItemState } from "@/lib/items/input";
import { flowStatus, frees, linkIndex, type FlowStatus } from "@/lib/items/links";
import type { ProjectColor } from "@/lib/projects/colors";
import type { ProjectStatus } from "@/lib/projects/input";

// Stats (spec P75, plan slice 48): five things worked out from the account's own items, each
// with a sentence. Pure: the page passes in the items, the projects, today's date and the
// person's time zone, so a test can fix the clock. Items in archived projects are left out,
// as on the board and the calendar.
export type StatProject = { id: string; name: string; status: ProjectStatus; color: ProjectColor | null };
export type StatItem = {
  id: string;
  title: string;
  state: ItemState;
  created_at: string;
  done_at: string | null;
  doing_since: string | null;
  project: StatProject | null;
  waitsOn: { id: string; title: string; done: boolean }[];
};
export type Stats = {
  days: 7 | 30;
  done: { rows: { id: string | null; name: string; color: ProjectColor | null; n: number }[]; total: number; sentence: string };
  quiet: { rows: { id: string; name: string; color: ProjectColor | null; open: number; days: number; never: boolean }[]; sentence: string };
  blockers: { rows: { id: string; title: string; project: string; status: FlowStatus; frees: number }[]; sentence: string };
  stuck: { rows: { id: string; title: string; project: string; days: number }[]; doing: number; long: number; sentence: string };
  weeks: { rows: { start: string; label: string; added: number; done: number }[]; sentence: string };
};

export const STAT_PERIODS = [7, 30] as const;
export const STUCK_DAYS = 5;
export const WEEKS = 8;
const BLOCKERS_SHOWN = 5;
const NO_PROJECT = "No project";

export function parseStatDays(raw: unknown): 7 | 30 {
  return raw === "7" ? 7 : 30;
}

const tasks = (n: number) => (n === 1 ? "1 task" : `${n} tasks`);
const daysWord = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const daysBetween = (from: string, to: string) => Math.round(dayNumber(to) - dayNumber(from));
const shortDay = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function buildStats(input: { items: StatItem[]; projects: StatProject[]; today: string; zone: string; days: 7 | 30 }): Stats {
  const { today, zone, days } = input;
  const dayOf = (iso: string) => todayIn(zone, new Date(iso));
  const items = input.items.filter((item) => item.project?.status !== "archived");
  const projectName = (item: StatItem) => item.project?.name ?? NO_PROJECT;

  // 1. Where the work went: items done in the period, per project.
  const from = addDays(today, -(days - 1));
  const perProject = new Map<string, { id: string | null; name: string; color: ProjectColor | null; n: number }>();
  for (const item of items) {
    if (item.done_at === null) continue;
    const day = dayOf(item.done_at);
    if (day < from || day > today) continue;
    const key = item.project?.id ?? "";
    const row = perProject.get(key) ?? { id: item.project?.id ?? null, name: projectName(item), color: item.project?.color ?? null, n: 0 };
    row.n += 1;
    perProject.set(key, row);
  }
  const doneRows = [...perProject.values()].sort((a, b) => b.n - a.n || Number(a.id === null) - Number(b.id === null) || a.name.localeCompare(b.name));
  const doneTotal = doneRows.reduce((sum, row) => sum + row.n, 0);
  const doneSentence = doneTotal === 0 ? `Nothing was done in the last ${days} days.` : `${doneRows[0].name} got the most: ${doneRows[0].n} of ${tasks(doneTotal)} done.`;

  // 2. Going quiet: active projects with open items, by days since one was done. A project
  // that has never finished anything counts from its first item.
  const quietRows: Stats["quiet"]["rows"] = [];
  for (const project of input.projects) {
    if (project.status !== "active") continue;
    const own = items.filter((item) => item.project?.id === project.id);
    const open = own.filter((item) => item.state !== "done").length;
    if (open === 0) continue;
    const doneDays = own.flatMap((item) => (item.done_at ? [dayOf(item.done_at)] : []));
    const never = doneDays.length === 0;
    const last = never ? own.map((item) => dayOf(item.created_at)).sort()[0] : doneDays.sort().at(-1)!;
    quietRows.push({ id: project.id, name: project.name, color: project.color, open, days: Math.max(0, daysBetween(last, today)), never });
  }
  quietRows.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
  const quietest = quietRows[0];
  const quietSentence = !quietest
    ? "No active project has open tasks."
    : quietest.never
      ? `${quietest.name}: nothing done yet, ${daysWord(quietest.days)} after its first task.`
      : quietest.days === 0
        ? "Every active project with open tasks had something done today."
        : `${quietest.name}: nothing done for ${daysWord(quietest.days)}.`;

  // 3. Biggest blockers: open items that hold up the most others, counting chains.
  const index = linkIndex(items);
  const blockerRows = items
    .filter((item) => item.state !== "done")
    .map((item) => ({ id: item.id, title: item.title, project: projectName(item), status: flowStatus(item), frees: frees(index, item.id) }))
    .filter((row) => row.frees > 0)
    .sort((a, b) => b.frees - a.frees || a.title.localeCompare(b.title, "en", { numeric: true }))
    .slice(0, BLOCKERS_SHOWN);
  const blockerSentence = blockerRows.length === 0 ? "Nothing is holding anything up." : `“${blockerRows[0].title}” holds up ${tasks(blockerRows[0].frees)}.`;

  // 4. Stuck in Doing: how long each item in Doing has been there.
  const stuckRows = items
    .filter((item) => item.state === "doing")
    .map((item) => ({ id: item.id, title: item.title, project: projectName(item), days: item.doing_since ? Math.max(0, daysBetween(dayOf(item.doing_since), today)) : 0 }))
    .sort((a, b) => b.days - a.days || a.title.localeCompare(b.title));
  const long = stuckRows.filter((row) => row.days >= STUCK_DAYS).length;
  const doing = stuckRows.length;
  const atOnce = `${doing} ${doing === 1 ? "is" : "are"} in Doing at once.`;
  const stuckSentence =
    doing === 0
      ? "Nothing is in Doing."
      : long === 0
        ? `Nothing has been in Doing for ${STUCK_DAYS} days or more. ${atOnce}`
        : `${tasks(long)} ${long === 1 ? "has" : "have"} been in Doing for ${STUCK_DAYS} days or more. ${atOnce}`;

  // 5. Added and done, by week: eight Monday-to-Sunday weeks ending with this one.
  const thisWeek = weekStart(today);
  const weekRows = Array.from({ length: WEEKS }, (_, i) => {
    const start = addDays(thisWeek, -7 * (WEEKS - 1 - i));
    return { start, label: i === WEEKS - 1 ? "This week" : shortDay(start), added: 0, done: 0 };
  });
  const weekOf = (iso: string) => weekRows.find((row) => row.start === weekStart(dayOf(iso)));
  for (const item of items) {
    const added = weekOf(item.created_at);
    if (added) added.added += 1;
    const done = item.done_at ? weekOf(item.done_at) : undefined;
    if (done) done.done += 1;
  }
  const now = weekRows[WEEKS - 1];
  const sum = (key: "added" | "done") => weekRows.reduce((total, row) => total + row[key], 0);
  const weekSentence = `This week so far: ${now.added} added, ${now.done} done. Over ${WEEKS} weeks: ${sum("added")} added, ${sum("done")} done.`;

  return {
    days,
    done: { rows: doneRows, total: doneTotal, sentence: doneSentence },
    quiet: { rows: quietRows, sentence: quietSentence },
    blockers: { rows: blockerRows, sentence: blockerSentence },
    stuck: { rows: stuckRows, doing, long, sentence: stuckSentence },
    weeks: { rows: weekRows, sentence: weekSentence },
  };
}
