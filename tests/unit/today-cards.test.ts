import { describe, expect, it } from "vitest";
import {
  cardAddress,
  cardHref,
  cardPageGroups,
  doNext,
  masterCounts,
  openCounts,
  openCountsLabel,
  parseCardAddress,
  projectCards,
  todayScope,
  type CardItem,
} from "@/lib/items/today-cards";

const TODAY = "2026-11-02";
const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const P3 = "33333333-3333-4333-8333-333333333333";
const proj = (id: string, name: string, color: "blue" | "teal" | null = null, status: "active" | "archived" = "active") => ({ id, name, status, color });
const A = proj(P1, "Pocket Pantry", "blue");
const B = proj(P2, "Crumb & Co.", "teal");

let n = 0;
function item(title: string, over: Partial<CardItem> = {}): CardItem {
  n += 1;
  return {
    id: `i${n}`,
    title,
    kind: "todo",
    priority: null,
    due_date: null,
    done_at: null,
    waitsOn: [],
    project: A,
    project_id: P1,
    ...over,
  };
}
const titles = (xs: CardItem[]) => xs.map((x) => x.title);

describe("todayScope", () => {
  it("keeps overdue, due today and undated; drops later dates, done, waiting, archived and undated ideas", () => {
    const scope = todayScope(
      [
        item("late", { due_date: "2026-10-30" }),
        item("now", { due_date: TODAY }),
        item("none"),
        item("tomorrow", { due_date: "2026-11-03" }),
        item("done", { due_date: TODAY, done_at: "2026-11-02T08:00:00Z" }),
        item("waits", { due_date: TODAY, waitsOn: [{ id: "x", title: "X", done: false }] }),
        item("archived", { due_date: TODAY, project: proj(P3, "Old", null, "archived"), project_id: P3 }),
        item("idea", { kind: "idea" }),
        item("dated idea", { kind: "idea", due_date: TODAY }),
      ],
      TODAY,
    );
    expect(titles(scope).sort()).toEqual(["dated idea", "late", "none", "now"]);
  });
});

describe("projectCards", () => {
  it("makes one card per project with counts and the most urgent item", () => {
    const { cards } = projectCards(
      [
        item("undated high", { priority: "high" }),
        item("today low", { due_date: TODAY, priority: "low" }),
        item("today high", { due_date: TODAY, priority: "high" }),
        item("late newer", { due_date: "2026-11-01" }),
        item("late oldest", { due_date: "2026-10-20" }),
        item("other", { project: B, project_id: P2 }),
      ],
      TODAY,
      [P1, P2],
    );
    expect(cards.map((c) => c.name)).toEqual(["Pocket Pantry", "Crumb & Co."]);
    const first = cards[0];
    expect(first.counts).toEqual({ overdue: 2, today: 2, undated: 1 });
    expect(first.top.title).toBe("late oldest");
    expect(first.color).toBe("blue");
    expect(first.id).toBe(P1);
  });

  it("picks the highest priority among the oldest-first overdue items of one date, then today, then undated", () => {
    const today = projectCards([item("a", { due_date: TODAY }), item("b", { due_date: TODAY, priority: "high" }), item("c")], TODAY, [P1]);
    expect(today.cards[0].top.title).toBe("b");
    const undated = projectCards([item("a", { priority: "low" }), item("b", { priority: "medium" })], TODAY, [P1]);
    expect(undated.cards[0].top.title).toBe("b");
  });

  it("inside overdue, a higher priority beats an older date, and the oldest date breaks a tie", () => {
    const r = projectCards(
      [item("old low", { due_date: "2026-10-01", priority: "low" }), item("new high", { due_date: "2026-10-30", priority: "high" }), item("old high", { due_date: "2026-10-10", priority: "high" })],
      TODAY,
      [P1],
    );
    expect(r.cards[0].top.title).toBe("old high");
  });

  it("orders cards: something overdue, then something due today, then undated only; ties by creation order", () => {
    const C = proj(P3, "Third", null);
    const { cards } = projectCards(
      [
        item("u1", { project: A, project_id: P1 }),
        item("t2", { project: B, project_id: P2, due_date: TODAY }),
        item("o3", { project: C, project_id: P3, due_date: "2026-10-01" }),
      ],
      TODAY,
      [P1, P2, P3],
    );
    expect(cards.map((c) => c.name)).toEqual(["Third", "Crumb & Co.", "Pocket Pantry"]);
    const tie = projectCards([item("x", { project: B, project_id: P2 }), item("y")], TODAY, [P1, P2]);
    expect(tie.cards.map((c) => c.name)).toEqual(["Pocket Pantry", "Crumb & Co."]);
  });

  it("puts items without a project on a No project card", () => {
    const { cards, noProject } = projectCards([item("loose", { project: null, project_id: null, due_date: TODAY })], TODAY, [P1]);
    expect(cards).toEqual([]);
    expect(noProject?.name).toBe("No project");
    expect(noProject?.id).toBeNull();
    expect(noProject?.color).toBeNull();
    expect(noProject?.counts).toEqual({ overdue: 0, today: 1, undated: 0 });
  });

  it("returns no card for a project with nothing in scope", () => {
    const { cards, noProject } = projectCards([item("later", { due_date: "2026-12-01" })], TODAY, [P1]);
    expect(cards).toEqual([]);
    expect(noProject).toBeNull();
  });
});

describe("masterCounts", () => {
  it("counts overdue plus today as now, and everything else open as more, per priority group", () => {
    const m = masterCounts(
      [
        item("h1", { priority: "high", due_date: "2026-10-01" }),
        item("h2", { priority: "high", due_date: TODAY }),
        item("h3", { priority: "high", due_date: "2026-11-20" }),
        item("h4", { priority: "high" }),
        item("m1", { priority: "medium", due_date: TODAY }),
        item("l1", { priority: "low" }),
        item("none", { due_date: TODAY }),
        item("done", { priority: "high", due_date: TODAY, done_at: "2026-11-02T01:00:00Z" }),
      ],
      TODAY,
    );
    expect(m.high).toEqual({ now: 2, more: 2 });
    expect(m.rest).toEqual({ now: 1, more: 1 });
  });
});

describe("cardPageGroups", () => {
  const items = [
    item("late", { due_date: "2026-10-30", priority: "high" }),
    item("now", { due_date: TODAY, priority: "high" }),
    item("soon", { due_date: "2026-11-05", priority: "high" }),
    item("far", { due_date: "2026-12-30", priority: "high" }),
    item("none", { priority: "high" }),
    item("mid", { priority: "medium", due_date: TODAY }),
    item("untagged", { due_date: TODAY, project: B, project_id: P2 }),
  ];
  it("master page covers every date of that priority", () => {
    const g = cardPageGroups(items, TODAY, { kind: "high" });
    expect(titles(g.overdue)).toEqual(["late"]);
    expect(titles(g.today)).toEqual(["now"]);
    expect(titles(g.upcoming)).toEqual(["soon", "far"]);
    expect(titles(g.undated)).toEqual(["none"]);
  });
  it("rest page is medium and low", () => {
    const g = cardPageGroups(items, TODAY, { kind: "rest" });
    expect(titles(g.today)).toEqual(["mid"]);
  });
  it("project and none pages hold only today scope and no upcoming", () => {
    const g = cardPageGroups(items, TODAY, { kind: "project", id: P1 });
    expect(titles(g.overdue)).toEqual(["late"]);
    expect(titles(g.upcoming)).toEqual([]);
    expect(titles(g.undated)).toEqual(["none"]);
    expect(cardPageGroups(items, TODAY, { kind: "none" }).today).toEqual([]);
  });
});

describe("card address", () => {
  it("parses the four kinds and nothing else", () => {
    expect(parseCardAddress(["high"])).toEqual({ kind: "high" });
    expect(parseCardAddress(["rest"])).toEqual({ kind: "rest" });
    expect(parseCardAddress(["none"])).toEqual({ kind: "none" });
    expect(parseCardAddress(["project", P1])).toEqual({ kind: "project", id: P1 });
    expect(parseCardAddress(["project", "nope"])).toBeNull();
    expect(parseCardAddress(["project"])).toBeNull();
    expect(parseCardAddress(["high", "x"])).toBeNull();
    expect(parseCardAddress(["Medium"])).toBeNull();
    expect(parseCardAddress([])).toBeNull();
  });
  it("builds the address back", () => {
    expect(cardHref({ kind: "high" })).toBe("/today/high");
    expect(cardHref({ kind: "project", id: P1 })).toBe(`/today/project/${P1}`);
    expect(cardAddress({ kind: "none" })).toEqual(["none"]);
  });
});

describe("openCounts (the Projects list)", () => {
  it("counts every open item by date, with no exclusions, so the parts add up to open", () => {
    const c = openCounts(
      [
        item("late", { due_date: "2026-10-30" }),
        item("now", { due_date: TODAY }),
        item("later", { due_date: "2026-12-01" }),
        item("none"),
        item("idea", { kind: "idea" }),
        item("waits", { due_date: TODAY, waitsOn: [{ id: "x", title: "X", done: false }] }),
        item("done", { due_date: TODAY, done_at: "2026-11-02T08:00:00Z" }),
      ],
      TODAY,
    );
    expect(c).toEqual({ open: 6, overdue: 1, today: 2, undated: 2 });
  });
  it("is all zero for no items", () => {
    expect(openCounts([], TODAY)).toEqual({ open: 0, overdue: 0, today: 0, undated: 0 });
  });
});

describe("openCountsLabel", () => {
  it("says open first, then the non-zero parts, in words", () => {
    expect(openCountsLabel({ open: 5, overdue: 1, today: 2, undated: 0 })).toBe("5 open, 1 overdue, 2 due today");
    expect(openCountsLabel({ open: 4, overdue: 0, today: 0, undated: 4 })).toBe("4 open, 4 with no date");
    expect(openCountsLabel({ open: 0, overdue: 0, today: 0, undated: 0 })).toBe("No open tasks");
  });
});

describe("doNext (the one task Today puts first)", () => {
  it("is the most urgent task of everything Today shows: overdue before today before undated, then priority, then the oldest date", () => {
    const list = [
      item("undated high", { priority: "high" }),
      item("today high", { priority: "high", due_date: TODAY }),
      item("late low", { priority: "low", due_date: "2026-10-20" }),
      item("late high, newer", { priority: "high", due_date: "2026-11-01" }),
      item("late high, older", { priority: "high", due_date: "2026-10-28" }),
    ];
    expect(doNext(list, TODAY)).toMatchObject({ item: { title: "late high, older" }, why: "overdue" });
    expect(doNext(list.slice(0, 2), TODAY)).toMatchObject({ item: { title: "today high" }, why: "today" });
    expect(doNext(list.slice(0, 1), TODAY)).toMatchObject({ item: { title: "undated high" }, why: "undated" });
  });
  it("leaves out what Today leaves out, and is nothing when nothing is in scope", () => {
    expect(doNext([], TODAY)).toBeNull();
    expect(
      doNext(
        [
          item("tomorrow", { due_date: "2026-11-03", priority: "high" }),
          item("done", { due_date: TODAY, done_at: "2026-11-02T08:00:00Z" }),
          item("waits", { due_date: TODAY, waitsOn: [{ id: "x", title: "X", done: false }] }),
          item("archived", { due_date: TODAY, project: proj(P3, "Old", null, "archived"), project_id: P3 }),
          item("idea", { kind: "idea" }),
        ],
        TODAY,
      ),
    ).toBeNull();
  });
});
