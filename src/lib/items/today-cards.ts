// The cards on Today and the page each one opens (plan slice 33). Pure, so the browser, the
// server and the unit tests share it. A card never holds a long list: it holds counts and the
// one most urgent item; the full list is on the card's own page.
import { isProjectId } from "@/lib/projects/input";
import type { ProjectColor } from "@/lib/projects/colors";
import type { Item } from "./data";
import { orderItems, todayGroups } from "./views";

export type CardItem = Pick<Item, "id" | "title" | "kind" | "priority" | "due_date" | "done_at" | "waitsOn" | "project" | "project_id">;

export type Bucket = "overdue" | "today" | "undated";
export type Counts = Record<Bucket, number>;

export type ProjectCard<T extends CardItem = CardItem> = {
  // The project's id, or null for the No project card.
  id: string | null;
  name: string;
  color: ProjectColor | null;
  counts: Counts;
  top: T;
};

// Which card a page shows. "high" is High priority, "rest" is Medium and low.
export type CardTarget = { kind: "high" } | { kind: "rest" } | { kind: "none" } | { kind: "project"; id: string };

const BUCKET_RANK: Record<Bucket, number> = { overdue: 0, today: 1, undated: 2 };

// Open items that are overdue, due today or have no date, minus what Today already leaves out
// (items waiting on an open item, items of archived projects, ideas with no date).
export function todayScope<T extends CardItem>(items: T[], today: string): T[] {
  const g = todayGroups(items, today);
  return [...g.overdue, ...g.today, ...g.undated];
}

function bucketOf(item: Pick<CardItem, "due_date">, today: string): Bucket {
  if (item.due_date === null) return "undated";
  return item.due_date < today ? "overdue" : "today";
}

// Overdue first, then today, then no date; inside each, higher priority first and, at the same
// priority, the oldest due date (the same rule the lists use: priority order keeps date order).
function mostUrgent<T extends CardItem>(items: T[], today: string): T {
  const byDate = [...items].sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
  const firstBucket = Math.min(...byDate.map((i) => BUCKET_RANK[bucketOf(i, today)]));
  const inBucket = byDate.filter((i) => BUCKET_RANK[bucketOf(i, today)] === firstBucket);
  return orderItems(inBucket, "priority")[0];
}

function countsOf(items: CardItem[], today: string): Counts {
  const counts: Counts = { overdue: 0, today: 0, undated: 0 };
  for (const i of items) counts[bucketOf(i, today)] += 1;
  return counts;
}

// One card per project with something in today scope, plus the No project card. Projects with
// something overdue come first, then with something due today, then undated only; ties keep the
// order of `projectOrder` (project creation order).
export function projectCards<T extends CardItem>(
  items: T[],
  today: string,
  projectOrder: string[],
): { cards: ProjectCard<T>[]; noProject: ProjectCard<T> | null } {
  const byProject = new Map<string | null, T[]>();
  for (const item of todayScope(items, today)) {
    const key = item.project_id ?? null;
    byProject.set(key, [...(byProject.get(key) ?? []), item]);
  }
  const make = (id: string | null, list: T[]): ProjectCard<T> => ({
    id,
    name: id === null ? "No project" : (list[0].project?.name ?? "Project"),
    color: id === null ? null : (list[0].project?.color ?? null),
    counts: countsOf(list, today),
    top: mostUrgent(list, today),
  });
  const rank = (c: ProjectCard<T>) => (c.counts.overdue > 0 ? 0 : c.counts.today > 0 ? 1 : 2);
  const position = (id: string | null) => {
    const at = projectOrder.indexOf(id ?? "");
    return at === -1 ? projectOrder.length : at;
  };
  const cards: ProjectCard<T>[] = [];
  for (const [id, list] of byProject) if (id !== null) cards.push(make(id, list));
  cards.sort((a, b) => rank(a) - rank(b) || position(a.id) - position(b.id));
  const loose = byProject.get(null);
  return { cards, noProject: loose ? make(null, loose) : null };
}

// The one task Today puts first (the Do next card): the most urgent of everything Today shows,
// with the reason it is first. Nothing when nothing is overdue, due today or undated.
export function doNext<T extends CardItem>(items: T[], today: string): { item: T; why: Bucket } | null {
  const scope = todayScope(items, today);
  if (scope.length === 0) return null;
  const item = mostUrgent(scope, today);
  return { item, why: bucketOf(item, today) };
}

const isHigh = (i: CardItem) => i.priority === "high";
const isRest = (i: CardItem) => i.priority === "medium" || i.priority === "low";

// The master cards' numbers. `now` is overdue plus due today ("needs you now"); `more` is the
// rest of that priority's open items: upcoming or undated. Items with no priority count in
// neither.
export function masterCounts<T extends CardItem>(items: T[], today: string): { high: { now: number; more: number }; rest: { now: number; more: number } } {
  const g = todayGroups(items, today);
  const tally = (match: (i: CardItem) => boolean) => ({
    now: [...g.overdue, ...g.today].filter(match).length,
    more: [...g.week, ...g.later, ...g.undated].filter(match).length,
  });
  return { high: tally(isHigh), rest: tally(isRest) };
}

export type CardPageGroups<T> = { overdue: T[]; today: T[]; upcoming: T[]; undated: T[] };

// The groups on a card's page. A master page covers every date of its priority (so it has
// Upcoming); a project or No project page holds today scope only.
export function cardPageGroups<T extends CardItem>(items: T[], today: string, target: CardTarget): CardPageGroups<T> {
  const g = todayGroups(items, today);
  if (target.kind === "high" || target.kind === "rest") {
    const match = target.kind === "high" ? isHigh : isRest;
    return {
      overdue: g.overdue.filter(match),
      today: g.today.filter(match),
      upcoming: [...g.week, ...g.later].filter(match),
      undated: g.undated.filter(match),
    };
  }
  const match = (i: T) => (target.kind === "none" ? i.project_id === null : i.project_id === target.id);
  return { overdue: g.overdue.filter(match), today: g.today.filter(match), upcoming: [], undated: g.undated.filter(match) };
}

// /today/high, /today/rest, /today/none, /today/project/<id>. Anything else is not a card.
export function parseCardAddress(segments: string[]): CardTarget | null {
  if (segments.length === 1) {
    if (segments[0] === "high") return { kind: "high" };
    if (segments[0] === "rest") return { kind: "rest" };
    if (segments[0] === "none") return { kind: "none" };
  }
  if (segments.length === 2 && segments[0] === "project" && isProjectId(segments[1])) return { kind: "project", id: segments[1] };
  return null;
}

export function cardAddress(target: CardTarget): string[] {
  return target.kind === "project" ? ["project", target.id] : [target.kind];
}

export function cardHref(target: CardTarget): string {
  return `/today/${cardAddress(target).join("/")}`;
}

export type OpenCounts = { open: number; overdue: number; today: number; undated: number };

// The Projects list: every open item of one project, counted by date. Unlike Today's cards
// nothing is left out (waiting items, ideas), so overdue + today + no date + later = open.
export function openCounts(items: Pick<CardItem, "due_date" | "done_at">[], today: string): OpenCounts {
  const c: OpenCounts = { open: 0, overdue: 0, today: 0, undated: 0 };
  for (const i of items) {
    if (i.done_at !== null) continue;
    c.open += 1;
    if (i.due_date === null) c.undated += 1;
    else if (i.due_date < today) c.overdue += 1;
    else if (i.due_date === today) c.today += 1;
  }
  return c;
}

// "5 open, 1 overdue, 2 due today": open first, then the non-zero parts.
export function openCountsLabel(c: OpenCounts): string {
  if (c.open === 0) return "No open tasks";
  return [`${c.open} open`, c.overdue > 0 ? `${c.overdue} overdue` : "", c.today > 0 ? `${c.today} due today` : "", c.undated > 0 ? `${c.undated} with no date` : ""]
    .filter(Boolean)
    .join(", ");
}
