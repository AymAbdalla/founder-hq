import { describe, expect, it } from "vitest";
import { DONE_WINDOW_DAYS, boardColumns, parseBoardProject, stateAnnouncement } from "@/lib/items/board";
import type { Item } from "@/lib/items/data";
import { parseItemInput } from "@/lib/items/input";

const NOW = new Date("2026-12-22T12:00:00Z");
const DAY = 86_400_000;
const active = { id: "00000000-0000-4000-8000-000000000001", name: "Alpha", status: "active" as const, color: null };
const other = { id: "00000000-0000-4000-8000-000000000002", name: "Beta", status: "active" as const, color: null };
const archived = { id: "00000000-0000-4000-8000-000000000003", name: "Old", status: "archived" as const, color: null };

function item(n: string, over: Partial<Item> = {}): Item {
  return {
    id: n,
    project_id: active.id,
    kind: "todo",
    priority: null,
    state: "todo",
    ref_number: 1,
    title: n,
    notes: null,
    due_date: null,
    due_time: null,
    done_at: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    project: active,
    waitsOn: [],
    holdsUp: [],
    ...over,
  };
}
const doneAgo = (n: string, days: number, over: Partial<Item> = {}) =>
  item(n, { state: "done", done_at: new Date(NOW.getTime() - days * DAY).toISOString(), ...over });
const titles = (xs: Item[]) => xs.map((x) => x.title);

describe("boardColumns", () => {
  it("puts each item in the column of its state, keeping the list order", () => {
    const cols = boardColumns([item("a"), item("b", { state: "doing" }), item("c"), doneAgo("d", 1)], { now: NOW, sort: "date" });
    expect(titles(cols.todo)).toEqual(["a", "c"]);
    expect(titles(cols.doing)).toEqual(["b"]);
    expect(titles(cols.done)).toEqual(["d"]);
  });

  it("shows only items done in the last 14 days", () => {
    expect(DONE_WINDOW_DAYS).toBe(14);
    const cols = boardColumns([doneAgo("in", 13), doneAgo("edge-out", 15), doneAgo("old", 200)], { now: NOW, sort: "date" });
    expect(titles(cols.done)).toEqual(["in"]);
  });

  it("leaves out items of archived projects, in every column", () => {
    const cols = boardColumns(
      [item("x", { project: archived, project_id: archived.id }), item("y", { project: archived, project_id: archived.id, state: "doing" }), doneAgo("z", 1, { project: archived, project_id: archived.id }), item("kept")],
      { now: NOW, sort: "date" },
    );
    expect(titles([...cols.todo, ...cols.doing, ...cols.done])).toEqual(["kept"]);
  });

  it("keeps Inbox items (no project)", () => {
    const cols = boardColumns([item("loose", { project: null, project_id: null })], { now: NOW, sort: "date" });
    expect(titles(cols.todo)).toEqual(["loose"]);
  });

  it("filters by one project, or by the Inbox", () => {
    const items = [item("a"), item("b", { project: other, project_id: other.id }), item("c", { project: null, project_id: null })];
    expect(titles(boardColumns(items, { now: NOW, sort: "date", project: other.id }).todo)).toEqual(["b"]);
    expect(titles(boardColumns(items, { now: NOW, sort: "date", project: "inbox" }).todo)).toEqual(["c"]);
    expect(titles(boardColumns(items, { now: NOW, sort: "date" }).todo)).toEqual(["a", "b", "c"]);
  });

  it("orders each column by priority when asked, keeping date order inside a level", () => {
    const cols = boardColumns([item("n1"), item("low", { priority: "low" }), item("hi", { priority: "high" }), item("n2")], { now: NOW, sort: "priority" });
    expect(titles(cols.todo)).toEqual(["hi", "low", "n1", "n2"]);
  });

  it("trusts the state field, not the done time, for the column", () => {
    const cols = boardColumns([item("odd", { state: "todo", done_at: null })], { now: NOW, sort: "date" });
    expect(titles(cols.todo)).toEqual(["odd"]);
  });
});

describe("parseBoardProject", () => {
  it("accepts a project id or inbox, and ignores anything else", () => {
    expect(parseBoardProject(active.id)).toBe(active.id);
    expect(parseBoardProject("inbox")).toBe("inbox");
    expect(parseBoardProject("nonsense")).toBeUndefined();
    expect(parseBoardProject(["a", "b"])).toBeUndefined();
    expect(parseBoardProject(undefined)).toBeUndefined();
    expect(parseBoardProject("")).toBeUndefined();
  });
});

describe("stateAnnouncement", () => {
  it("says the move in words", () => {
    expect(stateAnnouncement("Write the launch post", "doing")).toBe("Moved “Write the launch post” to Doing");
    expect(stateAnnouncement("Ship it", "done")).toBe("Moved “Ship it” to Done");
  });
});

describe("the state field in the item form", () => {
  const today = "2026-12-22";
  it("is optional, so the add box is unaffected", () => {
    const parsed = parseItemInput({ title: "x" }, today);
    expect(parsed).toMatchObject({ ok: true });
    expect(parsed.ok && "state" in parsed.value).toBe(false);
  });
  it("accepts to do, doing and done, and refuses anything else", () => {
    expect(parseItemInput({ title: "x", state: "doing" }, today)).toMatchObject({ ok: true, value: { state: "doing" } });
    expect(parseItemInput({ title: "x", state: "" }, today)).toMatchObject({ ok: true });
    expect(parseItemInput({ title: "x", state: "blocked" }, today)).toMatchObject({ ok: false });
  });
});
