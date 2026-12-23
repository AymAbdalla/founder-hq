import { describe, expect, it } from "vitest";
import { addDays, isDateString, isTimeString } from "@/lib/dates";
import { ITEM_KINDS, TITLE_MAX } from "@/lib/items/input";
import { isProjectColor } from "@/lib/projects/colors";
import { NAME_MAX, SUMMARY_MAX, KIND_MAX } from "@/lib/projects/input";
import { buildDemoSeed } from "@/lib/demo/seed";
import { AREAS, BODY_MAX, NAME_MAX as CHALLENGE_NAME_MAX, TITLE_MAX as MUST_DO_MAX, isWebLink } from "@/lib/daily/input";
import { computeProgress } from "@/lib/daily/progress";

// Plan slice 31: the invented sample data a demo visitor starts with. Pure: it takes today's
// date and returns the rows, so the same call always gives the same sample.
const TODAY = "2026-12-22";
const seed = buildDemoSeed(TODAY);

// The terms tests/e2e/no-personal-data.spec.ts looks for, matched as whole words.
const PERSONAL = ["aym", "~/aym", "morrow", "founder-hq", "aymabdalla"];
function alltext(): string {
  return [
    ...seed.projects.flatMap((p) => [p.name, p.kind, p.summary]),
    ...seed.items.flatMap((i) => [i.title, i.notes ?? ""]),
    seed.challenge.name,
    ...seed.challenge.mustDos.flatMap((m) => [m.title, m.link ?? ""]),
    ...seed.rules.map((r) => r.body),
  ]
    .join("\n")
    .toLowerCase();
}

describe("demo sample data", () => {
  it("has three projects of different kinds and 20 to 28 items", () => {
    expect(seed.projects).toHaveLength(3);
    expect(new Set(seed.projects.map((p) => p.kind)).size).toBe(3);
    expect(seed.items.length).toBeGreaterThanOrEqual(20);
    expect(seed.items.length).toBeLessThanOrEqual(28);
  });

  it("covers every kind and every state, and has items in the Inbox", () => {
    for (const kind of ITEM_KINDS) expect(seed.items.some((i) => i.kind === kind), kind).toBe(true);
    for (const state of ["todo", "doing", "done"]) expect(seed.items.some((i) => i.state === state), state).toBe(true);
    expect(seed.items.some((i) => i.project === null)).toBe(true);
    for (const p of seed.projects) expect(seed.items.some((i) => i.project === p.key), p.key).toBe(true);
  });

  it("has priorities, and a couple of waiting-on links between real items", () => {
    expect(new Set(seed.items.map((i) => i.priority)).size).toBeGreaterThanOrEqual(3);
    expect(seed.waits.length).toBeGreaterThanOrEqual(2);
    const keys = new Set(seed.items.map((i) => i.key));
    for (const w of seed.waits) {
      expect(keys.has(w.item)).toBe(true);
      expect(keys.has(w.on)).toBe(true);
      expect(w.item).not.toBe(w.on);
    }
  });

  it("dates are relative to the given today: overdue, today, this week, later this month, none", () => {
    const due = seed.items.filter((i) => i.state !== "done" && i.due_date).map((i) => i.due_date as string);
    expect(due.some((d) => d < TODAY)).toBe(true);
    expect(due.some((d) => d === TODAY)).toBe(true);
    expect(due.some((d) => d > TODAY && d <= addDays(TODAY, 7))).toBe(true);
    expect(due.some((d) => d > addDays(TODAY, 7) && d <= addDays(TODAY, 30))).toBe(true);
    expect(seed.items.some((i) => i.state !== "done" && i.due_date === null)).toBe(true);
  });

  it("moves with today: a later day gives the same sample shifted by the same number of days", () => {
    const later = buildDemoSeed("2027-03-09");
    expect(later.items.map((i) => i.title)).toEqual(seed.items.map((i) => i.title));
    const gap = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
    seed.items.forEach((item, n) => {
      const other = later.items[n];
      if (item.due_date === null) expect(other.due_date).toBeNull();
      else expect(gap(item.due_date, other.due_date as string)).toBe(gap(TODAY, "2027-03-09"));
    });
  });

  it("done items were finished over the last few weeks, none of them in the future", () => {
    const done = seed.items.filter((i) => i.state === "done");
    expect(done.length).toBeGreaterThanOrEqual(6);
    const days = done.map((i) => (Date.parse(`${TODAY}T23:59:59Z`) - Date.parse(i.done_at as string)) / 86_400_000);
    expect(Math.min(...days)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...days)).toBeGreaterThan(14);
    expect(Math.max(...days)).toBeLessThanOrEqual(40);
    for (const i of seed.items.filter((i) => i.state !== "done")) expect(i.done_at).toBeNull();
  });

  it("breaks none of the database's rules", () => {
    const titles = new Set<string>();
    for (const i of seed.items) {
      expect(i.title.trim().length).toBeGreaterThan(0);
      expect(i.title.length).toBeLessThanOrEqual(TITLE_MAX);
      expect(titles.has(i.title), `duplicate title ${i.title}`).toBe(false);
      titles.add(i.title);
      if (i.kind === "reminder") expect(i.due_date, i.title).not.toBeNull();
      if (i.due_time) {
        expect(isTimeString(i.due_time)).toBe(true);
        expect(i.due_date).not.toBeNull();
      }
      if (i.due_date) expect(isDateString(i.due_date)).toBe(true);
      if (i.state === "done") expect(i.done_at).not.toBeNull();
    }
    const names = new Set<string>();
    for (const p of seed.projects) {
      expect(p.name.length).toBeLessThanOrEqual(NAME_MAX);
      expect(p.kind.length).toBeLessThanOrEqual(KIND_MAX);
      expect(p.summary.length).toBeLessThanOrEqual(SUMMARY_MAX);
      expect(isProjectColor(p.color), p.name).toBe(true);
      expect(names.has(p.name.toLowerCase())).toBe(false);
      names.add(p.name.toLowerCase());
    }
    // Nothing waits on itself in a loop.
    const blockers = new Map(seed.waits.map((w) => [w.item, w.on]));
    for (const start of blockers.keys()) {
      const seen = new Set([start]);
      for (let at = blockers.get(start); at; at = blockers.get(at)) {
        expect(seen.has(at), `waiting loop at ${start}`).toBe(false);
        seen.add(at);
      }
    }
  });

  it("contains none of the personal terms the no-personal-data test looks for", () => {
    const text = alltext();
    for (const term of PERSONAL) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      expect(new RegExp(`(^|[^a-z0-9-])${escaped}($|[^a-z0-9-])`).test(text), term).toBe(false);
    }
  });
});

// Daily: one made-up challenge partway through with one earlier attempt that reset, and rules.
describe("demo Daily sample", () => {
  const c = seed.challenge;
  const progress = (today: string) =>
    computeProgress({
      challenge: { length_days: c.length_days, start_date: c.start_date, tracked_from: c.tracked_from, ended_on: null },
      mustDos: c.mustDos.map((m) => ({ id: m.key, added_on: c.tracked_from, removed_on: null })),
      ticks: c.ticks.map((t) => ({ must_do_id: t.must_do, day: t.day })),
      pauses: [],
      today,
    });

  it("is partway through, with exactly one earlier attempt that reset", () => {
    const p = progress(TODAY);
    expect(p.status).toBe("active");
    expect(p.dayNumber).toBe(7);
    expect(p.attempts).toHaveLength(1);
    expect(p.attempts[0]).toMatchObject({ outcome: "reset", days: 6 });
    expect(p.today).toEqual({ done: 2, total: 4 });
  });

  it("is dated from today: the same story on any later day", () => {
    const later = buildDemoSeed("2027-03-09");
    const q = computeProgress({
      challenge: { length_days: later.challenge.length_days, start_date: later.challenge.start_date, tracked_from: later.challenge.tracked_from, ended_on: null },
      mustDos: later.challenge.mustDos.map((m) => ({ id: m.key, added_on: later.challenge.tracked_from, removed_on: null })),
      ticks: later.challenge.ticks.map((t) => ({ must_do_id: t.must_do, day: t.day })),
      pauses: [],
      today: "2027-03-09",
    });
    expect(q.dayNumber).toBe(7);
    expect(q.attempts).toHaveLength(1);
  });

  it("has no tick in the future and every tick belongs to a must-do", () => {
    const keys = new Set(c.mustDos.map((m) => m.key));
    for (const t of c.ticks) {
      expect(t.day <= TODAY).toBe(true);
      expect(t.day >= c.start_date).toBe(true);
      expect(keys.has(t.must_do)).toBe(true);
    }
    expect(new Set(c.ticks.map((t) => `${t.must_do}|${t.day}`)).size).toBe(c.ticks.length);
  });

  it("keeps to the database's limits, and has a link only as a web address", () => {
    expect(c.name.length).toBeLessThanOrEqual(CHALLENGE_NAME_MAX);
    expect(c.length_days).toBeGreaterThanOrEqual(1);
    expect(c.tracked_from >= c.start_date).toBe(true);
    expect(c.mustDos.length).toBeGreaterThanOrEqual(4);
    for (const m of c.mustDos) {
      expect(m.title.length).toBeLessThanOrEqual(MUST_DO_MAX);
      if (m.area) expect(AREAS).toContain(m.area);
      if (m.link) expect(isWebLink(m.link)).toBe(true);
    }
    expect(c.mustDos.some((m) => m.link !== null)).toBe(true);
  });

  it("has rules in each of the four areas", () => {
    for (const area of AREAS) expect(seed.rules.some((r) => r.area === area), area).toBe(true);
    for (const r of seed.rules) expect(r.body.length).toBeLessThanOrEqual(BODY_MAX);
  });
});
