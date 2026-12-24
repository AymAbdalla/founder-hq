import { describe, expect, it } from "vitest";
import { START_MAX, cardFocus, type FocusItem } from "@/lib/items/today-focus";

// Slice 45 (spec P14, check 115): what an opened project card shows. Expected values are read
// off the tasks written in each test.
const TODAY = "2026-12-24";
const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const A = { id: P1, name: "Alpha", status: "active" as const, color: null };
const B = { id: P2, name: "Beta", status: "active" as const, color: null };

function t(id: string, over: Partial<FocusItem> = {}, waits: string[] = []): FocusItem {
  return { id, title: id, kind: "todo", priority: null, state: "todo", due_date: null, done_at: null, project: A, project_id: P1, waitsOn: waits.map((w) => ({ id: w, title: w, done: false })), ...over };
}
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe("cardFocus", () => {
  it("starts with the task that frees the most others, and says so (check 115)", () => {
    // base holds up b1 and b2, and b2 holds up b3: finishing base frees 3.
    const items = [t("late", { due_date: "2026-12-20", priority: "high" }), t("base"), t("b1", {}, ["base"]), t("b2", {}, ["base"]), t("b3", {}, ["b2"])];
    const focus = cardFocus(items, TODAY, P1);
    expect(focus.start[0].item.id).toBe("base");
    expect(focus.start[0].reasons).toEqual(["Frees 3 tasks"]);
    expect(focus.start[1].item.id).toBe("late");
    expect(focus.start[1].reasons).toEqual(["Overdue", "High priority"]);
  });

  it("gives every reason that applies, in a fixed order", () => {
    const items = [t("x", { state: "doing", due_date: TODAY, priority: "high" }), t("y", {}, ["x"])];
    expect(cardFocus(items, TODAY, P1).start[0].reasons).toEqual(["Frees 1 task", "Due today", "Already started", "High priority"]);
  });

  it("suggests at most three, never a waiting task, and never one with no reason", () => {
    expect(START_MAX).toBe(3);
    const items = [
      t("o1", { due_date: "2026-12-01" }),
      t("o2", { due_date: "2026-12-02" }),
      t("o3", { due_date: "2026-12-03" }),
      t("o4", { due_date: "2026-12-04" }),
      t("plain"),
      t("blocked", { due_date: "2026-12-01", priority: "high" }, ["plain2"]),
      t("plain2"),
    ];
    const focus = cardFocus(items, TODAY, P1);
    expect(ids(focus.start.map((s) => s.item))).toEqual(["plain2", "o1", "o2"]);
    expect(focus.start[0].reasons).toEqual(["Frees 1 task"]);
  });

  it("puts the rest of what is overdue or due today under Also today", () => {
    const items = [t("o1", { due_date: "2026-12-01" }), t("o2", { due_date: "2026-12-02" }), t("o3", { due_date: "2026-12-03" }), t("o4", { due_date: "2026-12-04" }), t("d1", { due_date: TODAY }), t("later", { due_date: "2027-01-05" }), t("none")];
    const focus = cardFocus(items, TODAY, P1);
    expect(ids(focus.start.map((s) => s.item))).toEqual(["o1", "o2", "o3"]);
    expect(ids(focus.also)).toEqual(["o4", "d1"]);
  });

  it("lists what holds others up, most freeing first, with the number each frees", () => {
    const items = [t("a"), t("b", {}, ["a"]), t("c", {}, ["b"]), t("solo"), t("z"), t("y", {}, ["z"])];
    const focus = cardFocus(items, TODAY, P1);
    expect(focus.holding.map((h) => [h.item.id, h.frees])).toEqual([
      ["a", 2],
      ["b", 1],
      ["z", 1],
    ]);
  });

  it("lists every open task of the project under All open tasks, waiting and undated ones too", () => {
    const items = [t("a"), t("waits", {}, ["a"]), t("idea", { kind: "idea" }), t("dated", { due_date: "2027-02-01" }), t("done", { state: "done", done_at: "2026-12-20T00:00:00Z" }), t("other", { project: B, project_id: P2 })];
    expect(ids(cardFocus(items, TODAY, P1).all)).toEqual(["a", "waits", "idea", "dated"]);
  });

  it("counts a task in another project that waits on this one", () => {
    const items = [t("mine"), t("theirs", { project: B, project_id: P2 }, ["mine"])];
    const focus = cardFocus(items, TODAY, P1);
    expect(focus.start[0].reasons).toEqual(["Frees 1 task"]);
    expect(ids(focus.all)).toEqual(["mine"]);
  });
});
