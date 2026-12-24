// What an opened project card shows (spec P14): where to start and why, what else is due, what
// holds other tasks up, and everything open. Pure, so it can be tested without a database.
import type { Item } from "./data";
import { flowStatus, frees, linkIndex } from "./links";

export type FocusItem = Pick<Item, "id" | "title" | "kind" | "priority" | "state" | "due_date" | "done_at" | "waitsOn" | "project" | "project_id">;
export type Suggestion<T> = { item: T; reasons: string[] };
export type CardFocus<T> = {
  // Up to three ready or started tasks, each with why it is suggested.
  start: Suggestion<T>[];
  // The rest of what is overdue or due today and can be worked on.
  also: T[];
  // Open tasks that other open tasks wait on, with how many each would free down the chain.
  holding: { item: T; frees: number }[];
  // Every open task of the card, waiting and undated ones included.
  all: T[];
};

export const START_MAX = 3;

// `items` is every open task of the account, so links into other projects count. A task is
// suggested only when there is a reason to give. The one that frees the most others comes
// first; after that the more urgent (overdue, due today, started, high priority).
export function cardFocus<T extends FocusItem>(items: T[], today: string, projectId: string): CardFocus<T> {
  const all = items.filter((i) => i.project_id === projectId && flowStatus(i) !== "done");
  const index = linkIndex(items);
  const freed = new Map(all.map((i) => [i.id, frees(index, i.id)]));

  const scored = all
    .filter((i) => flowStatus(i) !== "waiting")
    .map((item) => {
      const n = freed.get(item.id) ?? 0;
      const overdue = item.due_date !== null && item.due_date < today;
      const dueToday = item.due_date === today;
      const started = item.state === "doing";
      const high = item.priority === "high";
      const reasons = [n > 0 ? `Frees ${n} ${n === 1 ? "task" : "tasks"}` : "", overdue ? "Overdue" : "", dueToday ? "Due today" : "", started ? "Already started" : "", high ? "High priority" : ""].filter(Boolean);
      return { item, reasons, frees: n, urgency: (overdue ? 4 : 0) + (dueToday ? 3 : 0) + (started ? 2 : 0) + (high ? 2 : 0) };
    })
    .filter((s) => s.reasons.length > 0);
  scored.sort((a, b) => b.frees - a.frees || b.urgency - a.urgency);
  const start = scored.slice(0, START_MAX).map(({ item, reasons }) => ({ item, reasons }));
  const started = new Set(start.map((s) => s.item.id));

  const also = all.filter((i) => !started.has(i.id) && flowStatus(i) !== "waiting" && i.due_date !== null && i.due_date <= today);
  const holding = all
    .map((item) => ({ item, frees: freed.get(item.id) ?? 0 }))
    .filter((h) => h.frees > 0)
    .sort((a, b) => b.frees - a.frees);
  return { start, also, holding, all };
}
