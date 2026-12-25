import { describe, expect, it } from "vitest";
import { FLOW_MAX, flowChart, type FlowItem } from "@/lib/items/flow";

// Slice 43 (spec P73). Expected columns are read off the chains written in each test.
const P = { id: "p1", name: "Alpha" };
const Q = { id: "p2", name: "Beta" };
function t(id: string, waits: string[] = [], over: Partial<FlowItem> = {}): FlowItem {
  return { id, title: id.toUpperCase(), state: "todo", done_at: null, project_id: P.id, project: P, waitsOn: waits.map((w) => ({ id: w, title: w, done: false })), ...over };
}
const ids = (cols: { id: string }[][]) => cols.map((c) => c.map((n) => n.id));

describe("flowChart", () => {
  it("puts a task to the right of everything it waits on (check 117)", () => {
    const chart = flowChart([t("c", ["b"]), t("a"), t("b", ["a"])], P.id);
    expect(ids(chart.columns)).toEqual([["a"], ["b"], ["c"]]);
    expect(chart.edges).toEqual([
      { from: "a", to: "b", done: false },
      { from: "b", to: "c", done: false },
    ]);
    expect(chart.count).toBe(3);
  });

  it("uses the longest chain, so a task waiting on two sits after the later one", () => {
    // a -> b -> d, and a -> d directly: d must be in the third column, not the second.
    const chart = flowChart([t("a"), t("b", ["a"]), t("d", ["a", "b"])], P.id);
    expect(ids(chart.columns)).toEqual([["a"], ["b"], ["d"]]);
  });

  it("leaves out tasks with no links and counts them", () => {
    const chart = flowChart([t("a"), t("b", ["a"]), t("x"), t("y")], P.id);
    expect(ids(chart.columns)).toEqual([["a"], ["b"]]);
    expect(chart.unlinked).toBe(2);
  });

  it("shows a linked task from another project with that project's name, and the Inbox by name", () => {
    const other = t("o", [], { project_id: Q.id, project: Q });
    const inbox = t("i", [], { project_id: null, project: null });
    const chart = flowChart([other, inbox, t("b", ["o", "i"]), t("far", [], { project_id: Q.id, project: Q })], P.id);
    const flat = chart.columns.flat();
    expect(flat.find((n) => n.id === "o")?.from).toBe("Beta");
    expect(flat.find((n) => n.id === "i")?.from).toBe("Inbox");
    expect(flat.find((n) => n.id === "b")?.from).toBeNull();
    expect(flat.some((n) => n.id === "far")).toBe(false);
  });

  it("says each task's state in words and marks a finished link", () => {
    const done = t("a", [], { state: "done", done_at: "2026-12-20T00:00:00Z" });
    const chart = flowChart([done, { ...t("b"), waitsOn: [{ id: "a", title: "A", done: true }] }, t("c", ["b"], { state: "doing" })], P.id);
    expect(chart.columns.flat().map((n) => [n.id, n.status])).toEqual([
      ["a", "done"],
      ["b", "ready"],
      ["c", "doing"],
    ]);
    expect(chart.edges[0]).toEqual({ from: "a", to: "b", done: true });
  });

  it("leaves out chains that are finished from end to end", () => {
    const a = t("a", [], { state: "done", done_at: "2026-12-20T00:00:00Z" });
    const b = { ...t("b", [], { state: "done", done_at: "2026-12-21T00:00:00Z" }), waitsOn: [{ id: "a", title: "A", done: true }] };
    expect(flowChart([a, b], P.id).count).toBe(0);
  });

  it("gives the list only when the chart would have more than 60 boxes", () => {
    const chain = (n: number) => Array.from({ length: n }, (_, i) => t(`n${i}`, i === 0 ? [] : [`n${i - 1}`]));
    expect(FLOW_MAX).toBe(60);
    expect(flowChart(chain(60), P.id).listOnly).toBe(false);
    expect(flowChart(chain(61), P.id).listOnly).toBe(true);
    expect(flowChart(chain(61), P.id).count).toBe(61);
  });

  it("names what each task waits on, for the list version", () => {
    const chart = flowChart([t("a"), t("b", ["a"])], P.id);
    expect(chart.columns[1][0].waitsOn).toEqual(["A"]);
  });
});
