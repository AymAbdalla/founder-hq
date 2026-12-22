// What the board shows and where each card sits. Pure, so the server and the browser share it
// and it can be tested without a database.
import { isProjectId } from "@/lib/projects/input";
import type { Item } from "./data";
import { STATE_LABEL, type ItemState } from "./input";
import { orderItems, type Sort } from "./views";

export const DONE_WINDOW_DAYS = 14;
export const INBOX_FILTER = "inbox";
export type BoardColumns<T> = Record<ItemState, T[]>;

// The project filter in the address: a project id, "inbox", or nothing (all projects).
export function parseBoardProject(raw: unknown): string | undefined {
  if (raw === INBOX_FILTER) return INBOX_FILTER;
  return isProjectId(raw) ? raw : undefined;
}

export function groupByState<T extends { state: ItemState }>(cards: T[]): BoardColumns<T> {
  const columns: BoardColumns<T> = { todo: [], doing: [], done: [] };
  for (const card of cards) columns[card.state].push(card);
  return columns;
}

// Every item of the account except those in archived projects. Done items only while they were
// finished in the last 14 days. Each column follows the list order (spec P52), so there is no
// hand ordering.
export function boardColumns(items: Item[], opts: { now: Date; sort: Sort; project?: string }): BoardColumns<Item> {
  const since = opts.now.getTime() - DONE_WINDOW_DAYS * 86_400_000;
  const shown = items.filter((item) => {
    if (item.project?.status === "archived") return false;
    if (opts.project === INBOX_FILTER && item.project_id !== null) return false;
    if (opts.project && opts.project !== INBOX_FILTER && item.project_id !== opts.project) return false;
    if (item.state === "done") return item.done_at !== null && new Date(item.done_at).getTime() >= since;
    return true;
  });
  return groupByState(orderItems(shown, opts.sort));
}

// What a screen reader is told after a move.
export function stateAnnouncement(title: string, to: ItemState): string {
  return `Moved “${title}” to ${STATE_LABEL[to]}`;
}
