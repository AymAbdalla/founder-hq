import { describe, expect, it } from "vitest";
import {
  DONE_FIRST,
  DONE_SHORT_DAYS,
  DONE_WINDOW_DAYS,
  arrowTarget,
  boardFlow,
  boardItems,
  boardProgress,
  doneShown,
  moveAnnouncement,
  parseBoardPriority,
  parseBoardProject,
  parseBoardSearch,
  stateForColumn,
  type FlowCard,
} from "@/lib/items/board";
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
    doing_since: null,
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

describe("boardItems", () => {
  it("keeps the list order", () => {
    expect(titles(boardItems([item("a"), item("b", { state: "doing" }), item("c"), doneAgo("d", 1)], { now: NOW, sort: "date" }))).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps only items done in the last 14 days", () => {
    expect(DONE_WINDOW_DAYS).toBe(14);
    expect(titles(boardItems([doneAgo("in", 13), doneAgo("edge-out", 15), doneAgo("old", 200)], { now: NOW, sort: "date" }))).toEqual(["in"]);
  });

  it("leaves out items of archived projects, in every state", () => {
    const shown = boardItems(
      [item("x", { project: archived, project_id: archived.id }), item("y", { project: archived, project_id: archived.id, state: "doing" }), doneAgo("z", 1, { project: archived, project_id: archived.id }), item("kept")],
      { now: NOW, sort: "date" },
    );
    expect(titles(shown)).toEqual(["kept"]);
  });

  it("filters by one project, or by the Inbox", () => {
    const items = [item("a"), item("b", { project: other, project_id: other.id }), item("c", { project: null, project_id: null })];
    expect(titles(boardItems(items, { now: NOW, sort: "date", project: other.id }))).toEqual(["b"]);
    expect(titles(boardItems(items, { now: NOW, sort: "date", project: "inbox" }))).toEqual(["c"]);
    expect(titles(boardItems(items, { now: NOW, sort: "date" }))).toEqual(["a", "b", "c"]);
  });

  it("filters by priority and by words in the title, ignoring case", () => {
    const items = [item("Write the Post", { priority: "high" }), item("post the parcel"), item("Call Sam", { priority: "high" })];
    expect(titles(boardItems(items, { now: NOW, sort: "date", priority: "high" }))).toEqual(["Write the Post", "Call Sam"]);
    expect(titles(boardItems(items, { now: NOW, sort: "date", q: "POST" }))).toEqual(["Write the Post", "post the parcel"]);
    expect(titles(boardItems(items, { now: NOW, sort: "date", priority: "high", q: "post" }))).toEqual(["Write the Post"]);
  });

  it("orders by priority when asked, keeping date order inside a level", () => {
    expect(titles(boardItems([item("n1"), item("low", { priority: "low" }), item("hi", { priority: "high" }), item("n2")], { now: NOW, sort: "priority" }))).toEqual(["hi", "low", "n1", "n2"]);
  });
});

// A card as the browser holds it. `old` is "done more than 7 days ago".
function card(id: string, over: Partial<FlowCard> = {}): FlowCard {
  return { id, state: "todo", doneRank: 0, old: false, waitsOn: [], holdsUp: [], ...over };
}
const link = (id: string, done = false) => ({ id, title: id, done });
const cardIds = (xs: FlowCard[]) => xs.map((x) => x.id);

describe("boardFlow", () => {
  it("sorts To do cards into Waiting and Ready from their links (check 112)", () => {
    const flow = boardFlow([card("y", { holdsUp: [link("x")] }), card("x", { waitsOn: [link("y")] }), card("d", { state: "doing" }), card("z", { state: "done", doneRank: 5 })]);
    expect(cardIds(flow.columns.waiting)).toEqual(["x"]);
    expect(cardIds(flow.columns.ready)).toEqual(["y"]);
    expect(cardIds(flow.columns.doing)).toEqual(["d"]);
    expect(cardIds(flow.columns.done)).toEqual(["z"]);
  });

  it("frees a waiting card the moment its blocker's card is done, before any reload", () => {
    // The link still says "not done" (it was loaded earlier); the blocker's own card says done.
    const flow = boardFlow([card("y", { state: "done", doneRank: 9, holdsUp: [link("x")] }), card("x", { waitsOn: [link("y", false)] })]);
    expect(cardIds(flow.columns.ready)).toEqual(["x"]);
    expect(flow.waitingOn("x")).toEqual([]);
    expect(flow.holdingUp("y")).toEqual([link("x")]);
  });

  it("makes a card wait again when its blocker's card is reopened", () => {
    const flow = boardFlow([card("y", { holdsUp: [link("x")] }), card("x", { waitsOn: [link("y", true)] })]);
    expect(cardIds(flow.columns.waiting)).toEqual(["x"]);
  });

  it("uses the loaded link when the blocker is not on the board (filtered out)", () => {
    expect(cardIds(boardFlow([card("x", { waitsOn: [link("gone", false)] })]).columns.waiting)).toEqual(["x"]);
    expect(cardIds(boardFlow([card("x", { waitsOn: [link("gone", true)] })]).columns.ready)).toEqual(["x"]);
  });

  it("keeps a started card under Doing while it still waits, and says on how many", () => {
    const flow = boardFlow([card("x", { state: "doing", waitsOn: [link("a"), link("b"), link("c", true)] })]);
    expect(cardIds(flow.columns.doing)).toEqual(["x"]);
    expect(flow.waitingOn("x").map((w) => w.id)).toEqual(["a", "b"]);
  });

  it("does not count finished tasks as held up", () => {
    const flow = boardFlow([card("y", { holdsUp: [link("x"), link("w", true)] }), card("x", { state: "done", doneRank: 3, waitsOn: [link("y")] })]);
    expect(flow.holdingUp("y")).toEqual([]);
  });

  it("puts the newest finished card first under Done", () => {
    const flow = boardFlow([card("old", { state: "done", doneRank: 10 }), card("new", { state: "done", doneRank: 30 }), card("mid", { state: "done", doneRank: 20 })]);
    expect(cardIds(flow.columns.done)).toEqual(["new", "mid", "old"]);
  });
});

describe("doneShown", () => {
  const recent = (n: number) => Array.from({ length: n }, (_, i) => card(`r${i}`, { state: "done", doneRank: 100 - i }));
  it("shows six of the last 7 days first and keeps the rest for later (check 113)", () => {
    expect(DONE_FIRST).toBe(6);
    expect(DONE_SHORT_DAYS).toBe(7);
    const { first, older } = doneShown([...recent(8), card("o1", { state: "done", doneRank: 5, old: true })]);
    expect(cardIds(first)).toEqual(["r0", "r1", "r2", "r3", "r4", "r5"]);
    expect(cardIds(older)).toEqual(["r6", "r7", "o1"]);
  });
  it("offers nothing more when everything fits", () => {
    expect(doneShown(recent(6)).older).toEqual([]);
  });
});

describe("boardProgress", () => {
  it("counts each part and says it in words (check 114)", () => {
    const flow = boardFlow([
      card("w", { waitsOn: [link("r1")] }),
      card("r1"),
      card("r2"),
      card("d", { state: "doing" }),
      card("f1", { state: "done", doneRank: 9 }),
      card("f2", { state: "done", doneRank: 8 }),
      card("f3", { state: "done", doneRank: 1, old: true }),
    ]);
    expect(boardProgress(flow.columns)).toEqual({ done: 2, doing: 1, ready: 2, waiting: 1, words: "2 done this week · 1 doing · 2 ready · 1 waiting" });
  });
});

describe("moving a card", () => {
  it("turns a drop on Waiting or Ready into To do", () => {
    expect(stateForColumn("waiting")).toBe("todo");
    expect(stateForColumn("ready")).toBe("todo");
    expect(stateForColumn("doing")).toBe("doing");
    expect(stateForColumn("done")).toBe("done");
  });
  it("steps with the arrow keys: To do, Doing, Done", () => {
    expect(arrowTarget("waiting", 1)).toBe("doing");
    expect(arrowTarget("ready", 1)).toBe("doing");
    expect(arrowTarget("doing", 1)).toBe("done");
    expect(arrowTarget("done", 1)).toBeNull();
    expect(arrowTarget("done", -1)).toBe("doing");
    expect(arrowTarget("doing", -1)).toBe("todo");
    expect(arrowTarget("ready", -1)).toBeNull();
    expect(arrowTarget("waiting", -1)).toBeNull();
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

describe("moveAnnouncement", () => {
  it("says the move in words, with the column the card landed in", () => {
    expect(moveAnnouncement("Write the launch post", "doing", 0)).toBe("Moved “Write the launch post” to Doing");
    expect(moveAnnouncement("Ship it", "done", 0)).toBe("Moved “Ship it” to Done");
    expect(moveAnnouncement("Ship it", "ready", 0)).toBe("Moved “Ship it” to Ready");
  });
  it("warns when a card is started while it still waits, and says on how many", () => {
    expect(moveAnnouncement("Ship it", "doing", 2)).toBe("Moved “Ship it” to Doing. It still waits on 2 tasks.");
    expect(moveAnnouncement("Ship it", "doing", 1)).toBe("Moved “Ship it” to Doing. It still waits on 1 task.");
    expect(moveAnnouncement("Ship it", "waiting", 1)).toBe("Moved “Ship it” to Waiting. It waits on 1 task.");
  });
});

describe("the board's filters in the address", () => {
  it("accepts a known priority and ignores anything else", () => {
    expect(parseBoardPriority("high")).toBe("high");
    expect(parseBoardPriority("urgent")).toBeUndefined();
    expect(parseBoardPriority(["high"])).toBeUndefined();
  });
  it("trims the search words, caps them at 100 characters and ignores an empty search", () => {
    expect(parseBoardSearch("  post ")).toBe("post");
    expect(parseBoardSearch("   ")).toBeUndefined();
    expect(parseBoardSearch("x".repeat(150))).toBe("x".repeat(100));
    expect(parseBoardSearch(["a"])).toBeUndefined();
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
