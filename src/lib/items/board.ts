// What the board shows and where each card sits (spec P55). Pure, so the server and the browser
// share it and it can be tested without a database.
import { isProjectId } from "@/lib/projects/input";
import type { Item } from "./data";
import { isPriority, type ItemState, type Priority } from "./input";
import { FLOW_LABEL, type FlowStatus } from "./links";
import { orderItems, type Sort } from "./views";

// Done cards are loaded for 14 days. The column shows the last 7, six at first.
export const DONE_WINDOW_DAYS = 14;
export const DONE_SHORT_DAYS = 7;
export const DONE_FIRST = 6;
export const INBOX_FILTER = "inbox";
const SEARCH_MAX = 100;

// The filters in the address: a project id or "inbox", a priority, and words from the title.
export function parseBoardProject(raw: unknown): string | undefined {
  if (raw === INBOX_FILTER) return INBOX_FILTER;
  return isProjectId(raw) ? raw : undefined;
}
export function parseBoardPriority(raw: unknown): Priority | undefined {
  return isPriority(raw) ? raw : undefined;
}
export function parseBoardSearch(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const q = raw.trim().slice(0, SEARCH_MAX);
  return q === "" ? undefined : q;
}

// Every item of the account that the filters let through, except those in archived projects.
// Done items only while they were finished in the last 14 days. The list order is kept (spec
// P52), so there is no hand ordering.
export function boardItems(items: Item[], opts: { now: Date; sort: Sort; project?: string; priority?: Priority; q?: string }): Item[] {
  const since = opts.now.getTime() - DONE_WINDOW_DAYS * 86_400_000;
  const q = opts.q?.toLowerCase();
  const shown = items.filter((item) => {
    if (item.project?.status === "archived") return false;
    if (opts.project === INBOX_FILTER && item.project_id !== null) return false;
    if (opts.project && opts.project !== INBOX_FILTER && item.project_id !== opts.project) return false;
    if (opts.priority && item.priority !== opts.priority) return false;
    if (q && !item.title.toLowerCase().includes(q)) return false;
    if (item.state === "done") return item.done_at !== null && new Date(item.done_at).getTime() >= since;
    return true;
  });
  return orderItems(shown, opts.sort);
}

// A link as a card carries it: the other task, and whether it was done when the page loaded.
export type CardLink = { id: string; title: string; done: boolean };
// The part of a card the column logic needs. `doneRank` is when it was finished (bigger is
// newer); `old` is true when that was more than 7 days ago.
export type FlowCard = { id: string; state: ItemState; doneRank: number; old: boolean; waitsOn: CardLink[]; holdsUp: CardLink[] };
export type BoardFlow<T extends FlowCard> = {
  columns: Record<FlowStatus, T[]>;
  status: (id: string) => FlowStatus | undefined;
  // The tasks this card still waits on, and the open tasks that wait on it.
  waitingOn: (id: string) => CardLink[];
  holdingUp: (id: string) => CardLink[];
};

// Sorts the cards into Waiting, Ready, Doing and Done. Whether a linked task is finished is
// read from that task's own card when it is on the board, so a card moved a moment ago frees
// (or blocks) the others at once, before the server answers.
export function boardFlow<T extends FlowCard>(cards: T[]): BoardFlow<T> {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const open = (l: CardLink) => {
    const card = byId.get(l.id);
    return card ? card.state !== "done" : !l.done;
  };
  const waitingOn = (id: string) => (byId.get(id)?.waitsOn ?? []).filter(open);
  const holdingUp = (id: string) => (byId.get(id)?.holdsUp ?? []).filter(open);
  const statusOf = (card: T): FlowStatus => {
    if (card.state === "done") return "done";
    if (card.state === "doing") return "doing";
    return waitingOn(card.id).length > 0 ? "waiting" : "ready";
  };
  const columns: Record<FlowStatus, T[]> = { waiting: [], ready: [], doing: [], done: [] };
  const status = new Map<string, FlowStatus>();
  for (const card of cards) {
    const s = statusOf(card);
    status.set(card.id, s);
    columns[s].push(card);
  }
  columns.done.sort((a, b) => b.doneRank - a.doneRank);
  return { columns, status: (id) => status.get(id), waitingOn, holdingUp };
}

// Done shows six cards from the last 7 days; the rest, up to 14 days, wait behind "older".
export function doneShown<T extends FlowCard>(done: T[]): { first: T[]; older: T[] } {
  const recent = done.filter((c) => !c.old);
  return { first: recent.slice(0, DONE_FIRST), older: [...recent.slice(DONE_FIRST), ...done.filter((c) => c.old)] };
}

// The bar above the columns: how much is done this week, in hand, ready and waiting.
export function boardProgress(columns: Record<FlowStatus, FlowCard[]>) {
  const done = columns.done.filter((c) => !c.old).length;
  const [doing, ready, waiting] = [columns.doing.length, columns.ready.length, columns.waiting.length];
  return { done, doing, ready, waiting, words: `${done} done this week · ${doing} doing · ${ready} ready · ${waiting} waiting` };
}

// Waiting and Ready are both the stored state "To do": HQ sorts a card between them.
export function stateForColumn(status: FlowStatus): ItemState {
  return status === "doing" ? "doing" : status === "done" ? "done" : "todo";
}

// Right and Left arrow keys step a card through To do, Doing, Done.
export function arrowTarget(status: FlowStatus, step: 1 | -1): ItemState | null {
  const order: ItemState[] = ["todo", "doing", "done"];
  return order[order.indexOf(stateForColumn(status)) + step] ?? null;
}

// What a screen reader is told after a move, and the warning for starting a card that waits.
export function moveAnnouncement(title: string, to: FlowStatus, stillWaiting: number): string {
  const moved = `Moved “${title}” to ${FLOW_LABEL[to]}`;
  const tasks = `${stillWaiting} ${stillWaiting === 1 ? "task" : "tasks"}`;
  if (to === "doing" && stillWaiting > 0) return `${moved}. It still waits on ${tasks}.`;
  if (to === "waiting" && stillWaiting > 0) return `${moved}. It waits on ${tasks}.`;
  return moved;
}
