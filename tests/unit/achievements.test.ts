import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, FAMILIES } from "@/lib/achievements/catalog";
import { achievementsFor, bestChallengeRun, type StatsInput } from "@/lib/achievements/stats";

// Made-up data only. Times are UTC; the zone under test is New York unless a test says so.
const ZONE = "America/New_York";
type Row = StatsInput["items"][number];
let n = 0;
const item = (over: Partial<Row> = {}): Row => ({ id: `i${++n}`, project_id: null, kind: "todo", priority: null, due_date: null, done_at: null, created_at: "2026-03-01T15:00:00Z", ...over });
const done = (day: string, over: Partial<Row> = {}) => item({ done_at: `${day}T17:00:00Z`, ...over }); // noon or 1 pm in New York
const input = (over: Partial<StatsInput> = {}): StatsInput => ({ items: [], projects: [], ticks: [], challengeBest: 0, timeZone: ZONE, ...over });
const get = (result: ReturnType<typeof achievementsFor>, id: string) => result.all.find((a) => a.id === id)!;

describe("the catalog", () => {
  it("has more than 100 achievements, each with its own id, title and picture", () => {
    expect(ACHIEVEMENTS.length).toBe(112);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(112);
    expect(new Set(ACHIEVEMENTS.map((a) => a.title)).size).toBe(112);
    expect(new Set(ACHIEVEMENTS.map((a) => a.picture)).size).toBe(112);
  });
  it("lists every family's targets from small to large", () => {
    for (const f of FAMILIES) {
      const targets = f.tiers.map((t) => t.target);
      expect(targets, f.id).toEqual([...targets].sort((a, b) => a - b));
      expect(new Set(targets).size, f.id).toBe(8);
    }
  });
});

describe("achievementsFor", () => {
  it("earns nothing on an empty account, and shows the first target of each family as next", () => {
    const r = achievementsFor(input());
    expect(r.earned).toBe(0);
    expect(r.total).toBe(112);
    expect(get(r, "done-1")).toMatchObject({ earned: false, value: 0, earnedOn: null });
    expect(r.families.every((f) => f.next?.target === f.family.tiers[0].target)).toBe(true);
  });

  it("counts tasks done and dates each badge by the task that reached it", () => {
    const days = ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-09"];
    const r = achievementsFor(input({ items: [...days.map((d) => done(d)), item()] }));
    expect(get(r, "done-1")).toMatchObject({ earned: true, earnedOn: "2026-03-02" });
    expect(get(r, "done-5")).toMatchObject({ earned: true, earnedOn: "2026-03-09", value: 5 });
    expect(get(r, "done-10")).toMatchObject({ earned: false, value: 5, earnedOn: null });
    expect(r.families.find((f) => f.family.id === "done")!.next?.target).toBe(10);
  });

  it("uses the person's own day: a task ticked at 9:44 pm in New York belongs to that evening", () => {
    const r = achievementsFor(input({ items: [item({ done_at: "2026-06-11T01:44:00Z" })] }));
    expect(get(r, "done-1").earnedOn).toBe("2026-06-10");
    expect(achievementsFor(input({ timeZone: "UTC", items: [item({ done_at: "2026-06-11T01:44:00Z" })] })).all.find((a) => a.id === "done-1")!.earnedOn).toBe("2026-06-11");
  });

  it("counts different days, the longest run of days in a row, and the busiest day", () => {
    const r = achievementsFor(
      input({ items: [done("2026-03-02"), done("2026-03-03"), done("2026-03-03"), done("2026-03-03"), done("2026-03-04"), done("2026-03-10"), done("2026-03-11")] }),
    );
    expect(get(r, "days-3")).toMatchObject({ earned: true, earnedOn: "2026-03-04", value: 5 });
    expect(get(r, "days-7").earned).toBe(false);
    expect(get(r, "streak-2")).toMatchObject({ earned: true, earnedOn: "2026-03-03" });
    expect(get(r, "streak-3")).toMatchObject({ earned: true, earnedOn: "2026-03-04", value: 3 });
    expect(get(r, "streak-5").earned).toBe(false);
    expect(get(r, "busyday-3")).toMatchObject({ earned: true, earnedOn: "2026-03-03", value: 3 });
    expect(get(r, "busyday-4").earned).toBe(false);
  });

  it("a run of days carries across a month end and a clock change", () => {
    // Mar 8 2026 is the 23-hour day in New York.
    const r = achievementsFor(input({ items: ["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-07", "2026-03-08", "2026-03-09"].map((d) => done(d)) }));
    expect(get(r, "streak-3")).toMatchObject({ earned: true, earnedOn: "2026-03-01", value: 3 });
  });

  it("counts high priority, on time, ideas, features and reminders each on their own rule", () => {
    const r = achievementsFor(
      input({
        items: [
          done("2026-03-02", { priority: "high" }),
          done("2026-03-02", { priority: "low" }),
          done("2026-03-05", { due_date: "2026-03-05" }), // on the day counts
          done("2026-03-05", { due_date: "2026-03-09" }), // early counts
          done("2026-03-05", { due_date: "2026-03-04" }), // late does not
          item({ kind: "idea" }),
          item({ kind: "idea", done_at: "2026-03-06T17:00:00Z" }),
          done("2026-03-07", { kind: "feature" }),
          item({ kind: "feature" }), // open features do not count
          done("2026-03-08", { kind: "reminder", due_date: "2026-03-08" }),
        ],
      }),
    );
    expect(get(r, "high-1").value).toBe(1);
    expect(get(r, "ontime-1").value).toBe(3);
    expect(get(r, "ideas-1")).toMatchObject({ value: 2, earned: true });
    expect(get(r, "features-1")).toMatchObject({ value: 1, earnedOn: "2026-03-07" });
    expect(get(r, "features-2").earned).toBe(false);
    expect(get(r, "reminders-1").value).toBe(1);
    expect(get(r, "captured-10")).toMatchObject({ value: 10, earned: true });
  });

  it("counts projects, and the most tasks done in any one project", () => {
    const projects = [{ id: "p1", created_at: "2026-01-05T15:00:00Z" }, { id: "p2", created_at: "2026-02-05T15:00:00Z" }];
    const five = ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06"].map((d) => done(d, { project_id: "p2" }));
    const r = achievementsFor(input({ projects, items: [...five, done("2026-03-01", { project_id: "p1" }), done("2026-03-01")] }));
    expect(get(r, "projects-2")).toMatchObject({ earned: true, earnedOn: "2026-02-05", value: 2 });
    expect(get(r, "projects-3").earned).toBe(false);
    expect(get(r, "depth-5")).toMatchObject({ earned: true, earnedOn: "2026-03-06", value: 5 });
    expect(get(r, "depth-1").earnedOn).toBe("2026-03-01");
  });

  it("counts Daily ticks by their day, and takes the best challenge run as given", () => {
    const ticks = ["2026-04-01", "2026-04-01", "2026-04-02", "2026-04-03", "2026-04-03"].map((day) => ({ day }));
    const r = achievementsFor(input({ ticks, challengeBest: 7 }));
    expect(get(r, "ticks-5")).toMatchObject({ earned: true, earnedOn: "2026-04-03", value: 5 });
    expect(get(r, "ticks-10").earned).toBe(false);
    expect(get(r, "challenge-7")).toMatchObject({ earned: true, value: 7, earnedOn: null });
    expect(get(r, "challenge-10").earned).toBe(false);
  });

  it("takes a badge back when the tasks behind it are gone, and never counts a bad date", () => {
    const three = [done("2026-03-02"), done("2026-03-03"), done("2026-03-04")];
    expect(get(achievementsFor(input({ items: three })), "days-3").earned).toBe(true);
    expect(get(achievementsFor(input({ items: three.slice(1) })), "days-3").earned).toBe(false);
    const bad = achievementsFor(input({ items: [item({ done_at: "not a date", created_at: "also not a date" })] }));
    expect(bad.earned).toBe(0);
    expect(get(bad, "done-1").value).toBe(0);
  });

  it("totals the earned ones and names the closest one still to earn", () => {
    const r = achievementsFor(input({ items: [done("2026-03-02"), done("2026-03-03"), done("2026-03-04"), done("2026-03-05")] }));
    expect(r.earned).toBe(r.all.filter((a) => a.earned).length);
    expect(r.latest[0].earnedOn! >= r.latest[r.latest.length - 1].earnedOn!).toBe(true);
    expect(r.closest).toMatchObject({ id: "done-5", value: 4, target: 5 });
  });
});

describe("badge pictures", () => {
  it("has one picture for every achievement and no spare ones", async () => {
    const { BADGE_ART } = await import("@/components/badges");
    expect(Object.keys(BADGE_ART).sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());
  });

  it("keeps the pictures free of inline styles, ids, text and embedded content", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dir = "src/components/badges";
    for (const file of readdirSync(dir)) {
      const source = readFileSync(`${dir}/${file}`, "utf8");
      for (const banned of ["style=", "<defs", "<text", "<image", "<foreignObject", " id=", "href=", "dangerouslySetInnerHTML"]) {
        expect(source.includes(banned), `${file} contains ${banned}`).toBe(false);
      }
    }
  });
});

describe("the longest challenge run", () => {
  const run = (days: number, outcome = "reset") => ({ days, outcome });

  it("is the days done so far when nothing has closed", () => {
    expect(bestChallengeRun({ startDate: "2026-03-01", trackedFrom: "2026-03-01", attempts: [], daysDone: 6 })).toBe(6);
  });

  it("does not count days from before the challenge was added", () => {
    // Added on the 30th with a start date 29 days back: 29 days are credited, 1 was ticked.
    expect(bestChallengeRun({ startDate: "2026-03-01", trackedFrom: "2026-03-30", attempts: [], daysDone: 30 })).toBe(1);
    expect(bestChallengeRun({ startDate: "2026-03-01", trackedFrom: "2026-03-30", attempts: [run(30, "completed")], daysDone: 30 })).toBe(1);
    // Finished before it was ever tracked: nothing was ticked.
    expect(bestChallengeRun({ startDate: "2026-01-01", trackedFrom: "2026-03-30", attempts: [run(30, "completed")], daysDone: 88 })).toBe(0);
  });

  it("takes the credit off the first run only, and keeps a run that ended in a reset", () => {
    expect(bestChallengeRun({ startDate: "2026-03-01", trackedFrom: "2026-03-04", attempts: [run(10), run(14)], daysDone: 2 })).toBe(14);
    expect(bestChallengeRun({ startDate: "2026-03-01", trackedFrom: "2026-03-04", attempts: [run(10)], daysDone: 5 })).toBe(7);
  });
});
