import { describe, expect, it } from "vitest";
import { buildStats, type StatItem, type StatProject } from "@/lib/stats";

// Spec P75, plan slice 48. The clock is fixed: today is Wednesday 12 March 2031, so this week
// runs Mon 10 to Sun 16, and the eight weeks start on Mon 20 January.
const TODAY = "2031-03-12";
const kite: StatProject = { id: "p-kite", name: "Kite Shop", status: "active", color: "blue" };
const bake: StatProject = { id: "p-bake", name: "Crumb & Co.", status: "active", color: null };
const nap: StatProject = { id: "p-nap", name: "Sleepy Side Thing", status: "paused", color: null };
const old: StatProject = { id: "p-old", name: "Old Shop", status: "archived", color: null };
const PROJECTS = [kite, bake, nap, old];

let n = 0;
function item(title: string, over: Partial<StatItem> = {}): StatItem {
  n += 1;
  return { id: `i${n}`, title, state: over.done_at ? "done" : "todo", created_at: "2030-11-01T12:00:00Z", done_at: null, doing_since: null, project: kite, waitsOn: [], ...over };
}
const at = (day: string) => `${day}T12:00:00Z`;
const stats = (items: StatItem[], days: 7 | 30 = 30, zone = "UTC") => buildStats({ items, projects: PROJECTS, today: TODAY, zone, days });

describe("where the work went", () => {
  const items = [
    item("a", { done_at: at("2031-03-12") }),
    item("b", { done_at: at("2031-03-06") }),
    item("c", { done_at: at("2031-03-05") }),
    item("d", { done_at: at("2031-02-11") }),
    item("e", { done_at: at("2031-02-10") }),
    item("f", { done_at: at("2031-03-10"), project: bake }),
    item("g", { done_at: at("2031-03-11"), project: null }),
    item("h", { done_at: at("2031-03-11"), project: old }),
    item("open one"),
  ];
  it("counts items done in the last 30 days per project, most first, leaving archived projects out", () => {
    const s = stats(items, 30).done;
    expect(s.rows.map((r) => [r.name, r.n])).toEqual([["Kite Shop", 4], ["Crumb & Co.", 1], ["No project", 1]]);
    expect(s.total).toBe(6);
    expect(s.sentence).toBe("Kite Shop got the most: 4 of 6 tasks done.");
  });
  it("counts the last 7 days as today and the six days before", () => {
    const s = stats(items, 7).done;
    expect(s.rows.map((r) => [r.name, r.n])).toEqual([["Kite Shop", 2], ["Crumb & Co.", 1], ["No project", 1]]);
    expect(s.sentence).toBe("Kite Shop got the most: 2 of 4 tasks done.");
  });
  it("uses the person's own day: 11:30 UTC on 5 March is already 6 March in Auckland", () => {
    const late = [item("late", { done_at: "2031-03-05T11:30:00Z" })];
    expect(stats(late, 7, "UTC").done.total).toBe(0);
    expect(stats(late, 7, "Pacific/Auckland").done.total).toBe(1);
  });
  it("says so when nothing was done", () => {
    expect(stats([item("open")], 7).done).toMatchObject({ rows: [], total: 0, sentence: "Nothing was done in the last 7 days." });
  });
  it("says one task in the singular", () => {
    expect(stats([item("x", { done_at: at("2031-03-12") })], 7).done.sentence).toBe("Kite Shop got the most: 1 of 1 task done.");
  });
});

describe("going quiet", () => {
  it("lists active projects with open items by days since one was done, longest first", () => {
    const s = stats([
      item("kite open"),
      item("kite done", { done_at: at("2031-03-02") }),
      item("kite older", { done_at: at("2031-01-02") }),
      item("bake open", { project: bake, created_at: at("2031-02-20") }),
      item("bake open 2", { project: bake, created_at: at("2031-02-25") }),
      item("nap open", { project: nap }),
      item("old open", { project: old }),
      item("inbox open", { project: null }),
    ]).quiet;
    // Crumb & Co. has never finished anything: its 20 days run from its first item.
    expect(s.rows).toEqual([
      { id: "p-bake", name: "Crumb & Co.", color: null, open: 2, days: 20, never: true },
      { id: "p-kite", name: "Kite Shop", color: "blue", open: 1, days: 10, never: false },
    ]);
    expect(s.sentence).toBe("Crumb & Co.: nothing done yet, 20 days after its first task.");
  });
  it("names the quietest project that has finished something", () => {
    expect(stats([item("o"), item("d", { done_at: at("2031-03-02") })]).quiet.sentence).toBe("Kite Shop: nothing done for 10 days.");
    expect(stats([item("o"), item("d", { done_at: at("2031-03-11") })]).quiet.sentence).toBe("Kite Shop: nothing done for 1 day.");
  });
  it("leaves out a project with nothing open, and says so when there is none", () => {
    const s = stats([item("d", { done_at: at("2031-03-02") })]).quiet;
    expect(s.rows).toEqual([]);
    expect(s.sentence).toBe("No active project has open tasks.");
  });
  it("says so when the quietest project had something done today", () => {
    expect(stats([item("o"), item("d", { done_at: at("2031-03-12") })]).quiet.sentence).toBe("Every active project with open tasks had something done today.");
  });
});

describe("biggest blockers", () => {
  it("ranks open items by how many others they hold up, counting chains", () => {
    const a = item("Order the fabric");
    const b = item("Sew the kite", { waitsOn: [{ id: a.id, title: a.title, done: false }] });
    const c = item("Photograph the kite", { waitsOn: [{ id: b.id, title: b.title, done: false }] });
    const d = item("List it in the shop", { waitsOn: [{ id: c.id, title: c.title, done: false }, { id: a.id, title: a.title, done: false }], project: bake });
    const doneBlocker = item("Buy thread", { done_at: at("2031-03-01") });
    const e = item("Hem the edges", { waitsOn: [{ id: doneBlocker.id, title: doneBlocker.title, done: true }] });
    const s = stats([a, b, c, d, doneBlocker, e, item("Loose task")]).blockers;
    expect(s.rows.map((r) => [r.title, r.frees, r.status, r.project])).toEqual([
      ["Order the fabric", 3, "ready", "Kite Shop"],
      ["Sew the kite", 2, "waiting", "Kite Shop"],
      ["Photograph the kite", 1, "waiting", "Kite Shop"],
    ]);
    expect(s.sentence).toBe("“Order the fabric” holds up 3 tasks.");
  });
  it("shows at most five, and says so when nothing holds anything up", () => {
    const many: StatItem[] = [];
    for (let i = 0; i < 7; i++) {
      const blocker = item(`Blocker ${i}`);
      many.push(blocker, item(`Waiter ${i}`, { waitsOn: [{ id: blocker.id, title: blocker.title, done: false }] }));
    }
    expect(stats(many).blockers.rows).toHaveLength(5);
    expect(stats(many).blockers.sentence).toBe("“Blocker 0” holds up 1 task.");
    expect(stats([item("alone")]).blockers).toMatchObject({ rows: [], sentence: "Nothing is holding anything up." });
  });
});

describe("stuck in Doing", () => {
  it("counts days in Doing from doing_since and flags 5 days or more", () => {
    const s = stats([
      item("Nine days", { state: "doing", doing_since: at("2031-03-03") }),
      item("Five days", { state: "doing", doing_since: at("2031-03-07"), project: bake }),
      item("Four days", { state: "doing", doing_since: at("2031-03-08") }),
      item("Started today", { state: "doing", doing_since: at("2031-03-12") }),
      item("Not started", { doing_since: null }),
      item("Archived doing", { state: "doing", doing_since: at("2031-01-01"), project: old }),
    ]).stuck;
    expect(s.rows.map((r) => [r.title, r.days, r.project])).toEqual([["Nine days", 9, "Kite Shop"], ["Five days", 5, "Crumb & Co."], ["Four days", 4, "Kite Shop"], ["Started today", 0, "Kite Shop"]]);
    expect(s.doing).toBe(4);
    expect(s.long).toBe(2);
    expect(s.sentence).toBe("2 tasks have been in Doing for 5 days or more. 4 are in Doing at once.");
  });
  it("uses the singular, and says so when nothing is in Doing", () => {
    expect(stats([item("x", { state: "doing", doing_since: at("2031-03-01") })]).stuck.sentence).toBe("1 task has been in Doing for 5 days or more. 1 is in Doing at once.");
    expect(stats([item("x", { state: "doing", doing_since: at("2031-03-11") })]).stuck.sentence).toBe("Nothing has been in Doing for 5 days or more. 1 is in Doing at once.");
    expect(stats([item("x")]).stuck).toMatchObject({ rows: [], doing: 0, long: 0, sentence: "Nothing is in Doing." });
  });
});

describe("added and done, by week", () => {
  it("counts eight Monday-to-Sunday weeks ending with this one", () => {
    const s = stats([
      item("this week 1", { created_at: at("2031-03-10"), done_at: at("2031-03-12") }),
      item("this week 2", { created_at: at("2031-03-12") }),
      item("last sunday", { created_at: at("2031-03-09"), done_at: at("2031-03-09") }),
      item("first week", { created_at: at("2031-01-20"), done_at: at("2031-01-26") }),
      item("too early", { created_at: at("2031-01-19"), done_at: at("2031-01-19") }),
      item("archived", { created_at: at("2031-03-11"), done_at: at("2031-03-11"), project: old }),
    ]).weeks;
    expect(s.rows.map((r) => r.start)).toEqual(["2031-01-20", "2031-01-27", "2031-02-03", "2031-02-10", "2031-02-17", "2031-02-24", "2031-03-03", "2031-03-10"]);
    expect(s.rows.map((r) => [r.added, r.done])).toEqual([[1, 1], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [1, 1], [2, 1]]);
    expect(s.rows.map((r) => r.label)).toEqual(["Jan 20", "Jan 27", "Feb 3", "Feb 10", "Feb 17", "Feb 24", "Mar 3", "This week"]);
    expect(s.sentence).toBe("This week so far: 2 added, 1 done. Over 8 weeks: 4 added, 3 done.");
  });
});
