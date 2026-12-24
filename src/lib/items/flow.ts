// A project's flow chart (spec P73): its linked tasks in columns, left to right, so a task is
// always to the right of everything it waits on. Pure: the page draws what this returns.
import type { Item } from "./data";
import { flowStatus, type FlowStatus } from "./links";

export type FlowItem = Pick<Item, "id" | "title" | "state" | "done_at" | "project_id" | "waitsOn"> & { project: { id: string; name: string } | null };
// `from` is the other project's name (or "Inbox") when the task is not in this project.
export type FlowNode = { id: string; title: string; status: FlowStatus; from: string | null; waitsOn: string[] };
export type FlowEdge = { from: string; to: string; done: boolean };
export type Flow = { columns: FlowNode[][]; edges: FlowEdge[]; count: number; unlinked: number; listOnly: boolean };

// More boxes than this and the page gives the list only: a drawing that size stops helping.
export const FLOW_MAX = 60;

export function flowChart(items: FlowItem[], projectId: string): Flow {
  const byId = new Map(items.map((i) => [i.id, i]));
  const waiters = new Map<string, string[]>();
  for (const item of items) {
    for (const w of item.waitsOn) {
      if (!byId.has(w.id)) continue;
      waiters.set(w.id, [...(waiters.get(w.id) ?? []), item.id]);
    }
  }
  const blockers = (item: FlowItem) => item.waitsOn.filter((w) => byId.has(w.id)).map((w) => w.id);

  // Start from this project's open tasks that have a link, then add what they link to directly.
  // A chain that is finished from end to end has no open task, so it drops out.
  const open = items.filter((i) => i.project_id === projectId && flowStatus(i) !== "done");
  const linked = open.filter((i) => blockers(i).length > 0 || (waiters.get(i.id) ?? []).length > 0);
  const inChart = new Set<string>();
  for (const item of linked) {
    inChart.add(item.id);
    for (const id of blockers(item)) inChart.add(id);
    for (const id of waiters.get(item.id) ?? []) inChart.add(id);
  }

  // Column = the longest chain of blockers behind the task. Loops can't exist (the database
  // refuses them); `visiting` only keeps a broken row from hanging the page.
  const column = new Map<string, number>();
  const visiting = new Set<string>();
  const columnOf = (id: string): number => {
    const known = column.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    let col = 0;
    for (const b of blockers(byId.get(id) as FlowItem)) if (inChart.has(b)) col = Math.max(col, columnOf(b) + 1);
    visiting.delete(id);
    column.set(id, col);
    return col;
  };
  // Walk in an order that keeps the call stack shallow for long chains: blockers first.
  const order = [...inChart];
  const pending = [...order];
  while (pending.length > 0) {
    const id = pending[pending.length - 1];
    const waiting = blockers(byId.get(id) as FlowItem).filter((b) => inChart.has(b) && !column.has(b) && !visiting.has(b));
    if (waiting.length > 0 && !visiting.has(id)) {
      visiting.add(id);
      pending.push(...waiting);
      continue;
    }
    pending.pop();
    visiting.delete(id);
    if (!column.has(id)) columnOf(id);
  }

  const columns: FlowNode[][] = [];
  const row = new Map<string, number>();
  const width = Math.max(-1, ...column.values()) + 1;
  for (let c = 0; c < width; c++) {
    const here = order.filter((id) => column.get(id) === c).map((id) => byId.get(id) as FlowItem);
    // Keep a task near the ones it waits on, so the lines cross less.
    const pull = (item: FlowItem) => {
      const rows = blockers(item).filter((b) => row.has(b)).map((b) => row.get(b) as number);
      return rows.length === 0 ? Number.MAX_SAFE_INTEGER : rows.reduce((a, b) => a + b, 0) / rows.length;
    };
    here.sort((a, b) => pull(a) - pull(b) || a.title.localeCompare(b.title));
    here.forEach((item, r) => row.set(item.id, r));
    columns.push(
      here.map((item) => ({
        id: item.id,
        title: item.title,
        status: flowStatus(item),
        from: item.project_id === projectId ? null : (item.project?.name ?? "Inbox"),
        waitsOn: blockers(item).filter((b) => inChart.has(b)).map((b) => (byId.get(b) as FlowItem).title).sort((a, b) => a.localeCompare(b)),
      })),
    );
  }

  const edges: FlowEdge[] = [];
  for (const col of columns) {
    for (const node of col) {
      const froms = blockers(byId.get(node.id) as FlowItem).filter((b) => inChart.has(b));
      froms.sort((a, b) => (byId.get(a) as FlowItem).title.localeCompare((byId.get(b) as FlowItem).title));
      for (const from of froms) edges.push({ from, to: node.id, done: flowStatus(byId.get(from) as FlowItem) === "done" });
    }
  }
  return { columns, edges, count: inChart.size, unlinked: open.length - linked.length, listOnly: inChart.size > FLOW_MAX };
}
