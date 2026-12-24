// Links between tasks, read both ways (spec 3.3 "Waiting on" and "holding up", P53). Pure, so
// the server and the browser share it and it can be tested without a database.
import type { Item } from "./data";

export type LinkItem = Pick<Item, "id" | "state" | "done_at" | "waitsOn">;

// Where a task stands once its links are read. Waiting and Ready are both the stored state
// "To do": Waiting while something it waits on is still open, Ready otherwise.
export type FlowStatus = "waiting" | "ready" | "doing" | "done";
export const FLOW_STATUSES: FlowStatus[] = ["waiting", "ready", "doing", "done"];
export const FLOW_LABEL: Record<FlowStatus, string> = { waiting: "Waiting", ready: "Ready", doing: "Doing", done: "Done" };

const isDone = (item: Pick<Item, "state" | "done_at">) => item.state === "done" || item.done_at !== null;

export function flowStatus(item: LinkItem): FlowStatus {
  if (isDone(item)) return "done";
  if (item.state === "doing") return "doing";
  return item.waitsOn.some((w) => !w.done) ? "waiting" : "ready";
}

export type LinkIndex<T extends LinkItem> = { holds: (id: string) => T[] };

// For every task, the open tasks that wait on it. Built once per page from links already loaded.
export function linkIndex<T extends LinkItem>(items: T[]): LinkIndex<T> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    if (isDone(item)) continue;
    for (const w of item.waitsOn) {
      const list = map.get(w.id);
      if (list) list.push(item);
      else map.set(w.id, [item]);
    }
  }
  return { holds: (id) => map.get(id) ?? [] };
}

// How many open tasks, down every chain, wait on this one directly or through others. Each is
// counted once. A loop can't exist (the database refuses it), and the seen set would end one anyway.
export function frees<T extends LinkItem>(index: LinkIndex<T>, id: string): number {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length > 0) {
    for (const next of index.holds(stack.pop() as string)) {
      if (seen.has(next.id) || next.id === id) continue;
      seen.add(next.id);
      stack.push(next.id);
    }
  }
  return seen.size;
}

// "Waiting on 2", "Holding up 3": the words a card or row shows. Empty when there are no links.
export function linkWords(counts: { waitingOn: number; holdingUp: number }): string[] {
  return [counts.waitingOn > 0 ? `Waiting on ${counts.waitingOn}` : "", counts.holdingUp > 0 ? `Holding up ${counts.holdingUp}` : ""].filter(Boolean);
}
