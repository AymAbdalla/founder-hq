import { describe, expect, it } from "vitest";
import { addDays, todayIn } from "@/lib/dates";
import { canChangeTick, computeProgress, startDateProblem, type ProgressChallenge, type ProgressMustDo, type ProgressPause, type ProgressTick } from "@/lib/daily/progress";

// The day number is worked out from the start date, the must-dos, the ticks and the pauses.
// Pure: it is given today's date as text, so no clock and no zone is involved here.
const TZ = "America/New_York";

function challenge(over: Partial<ProgressChallenge> = {}): ProgressChallenge {
  return { length_days: 30, start_date: "2026-12-01", tracked_from: "2026-12-01", ended_on: null, ...over };
}
function mustDo(id: string, over: Partial<ProgressMustDo> = {}): ProgressMustDo {
  return { id, added_on: "2026-12-01", removed_on: null, ...over };
}
const days = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
// Ticks for the given must-dos on every listed day.
const tick = (ids: string[], list: string[]): ProgressTick[] => ids.flatMap((id) => list.map((day) => ({ must_do_id: id, day })));

describe("plain progress", () => {
  it("counts each fully ticked day, and today is the next day number", () => {
    const p = computeProgress({ challenge: challenge(), mustDos: [mustDo("a"), mustDo("b")], ticks: tick(["a", "b"], days("2026-12-01", "2026-12-04")), pauses: [], today: "2026-12-05" });
    expect(p.status).toBe("active");
    expect(p.dayNumber).toBe(5);
    expect(p.today).toEqual({ done: 0, total: 2 });
    expect(p.attempts).toEqual([]);
    expect(p.currentStart).toBe("2026-12-01");
  });

  it("shows today's ticks as done out of total", () => {
    const p = computeProgress({ challenge: challenge(), mustDos: [mustDo("a"), mustDo("b")], ticks: [...tick(["a", "b"], ["2026-12-01"]), ...tick(["a"], ["2026-12-02"])], pauses: [], today: "2026-12-02" });
    expect(p.dayNumber).toBe(2);
    expect(p.today).toEqual({ done: 1, total: 2 });
  });

  it("is day 1 on the first day", () => {
    const p = computeProgress({ challenge: challenge(), mustDos: [mustDo("a")], ticks: [], pauses: [], today: "2026-12-01" });
    expect(p.dayNumber).toBe(1);
    expect(p.yesterday).toBeNull();
  });
});

describe("a miss", () => {
  const base = { challenge: challenge(), mustDos: [mustDo("a"), mustDo("b")], pauses: [] as ProgressPause[] };
  const ticks = [...tick(["a", "b"], ["2026-12-01", "2026-12-02", "2026-12-03"]), ...tick(["a"], ["2026-12-04"])];

  it("resets the next morning: one missed must-do means day 1 again", () => {
    const p = computeProgress({ ...base, ticks, today: "2026-12-05" });
    expect(p.dayNumber).toBe(1);
    expect(p.currentStart).toBe("2026-12-05");
    expect(p.attempts).toEqual([{ startDay: "2026-12-01", endDay: "2026-12-04", days: 3, outcome: "reset" }]);
    expect(p.resetFromYesterday).toBe(true);
    expect(p.yesterday).toMatchObject({ day: "2026-12-04", total: 2, done: 1, missing: ["b"], fixable: true });
  });

  it("does not count today as a miss while the day is not over", () => {
    const p = computeProgress({ ...base, ticks: tick(["a", "b"], ["2026-12-01", "2026-12-02", "2026-12-03"]), today: "2026-12-04" });
    expect(p.dayNumber).toBe(4);
    expect(p.today).toEqual({ done: 0, total: 2 });
    expect(p.attempts).toEqual([]);
    expect(p.resetFromYesterday).toBe(false);
  });

  it("puts the count back when yesterday's missing tick is added", () => {
    const fixed = [...ticks, ...tick(["b"], ["2026-12-04"])];
    const p = computeProgress({ ...base, ticks: fixed, today: "2026-12-05" });
    expect(p.dayNumber).toBe(5);
    expect(p.attempts).toEqual([]);
    expect(p.resetFromYesterday).toBe(false);
    expect(p.yesterday).toMatchObject({ missing: [], done: 2, total: 2 });
  });

  it("starts the next attempt the day after the miss, and several resets in a row are each listed", () => {
    // Day 1 done, day 2 missed, day 3 missed, day 4 missed; today is the 5th.
    const p = computeProgress({ ...base, ticks: tick(["a", "b"], ["2026-12-01"]), today: "2026-12-05" });
    expect(p.dayNumber).toBe(1);
    expect(p.attempts).toEqual([
      { startDay: "2026-12-01", endDay: "2026-12-02", days: 1, outcome: "reset" },
      { startDay: "2026-12-03", endDay: "2026-12-03", days: 0, outcome: "reset" },
      { startDay: "2026-12-04", endDay: "2026-12-04", days: 0, outcome: "reset" },
    ]);
    expect(p.currentStart).toBe("2026-12-05");
  });

  it("counts again after a reset", () => {
    const more = [...ticks, ...tick(["a", "b"], ["2026-12-05", "2026-12-06"])];
    const p = computeProgress({ ...base, ticks: more, today: "2026-12-07" });
    expect(p.dayNumber).toBe(3);
    expect(p.currentStart).toBe("2026-12-05");
    expect(p.resetFromYesterday).toBe(false);
  });
});

describe("pause", () => {
  const two = [mustDo("a")];
  it("neither counts nor resets", () => {
    const p = computeProgress({
      challenge: challenge(),
      mustDos: two,
      ticks: tick(["a"], ["2026-12-01", "2026-12-02", "2026-12-07"]),
      pauses: [{ start_day: "2026-12-03", end_day: "2026-12-06" }],
      today: "2026-12-08",
    });
    expect(p.status).toBe("active");
    expect(p.dayNumber).toBe(4); // days 1, 2 and 7 done
    expect(p.attempts).toEqual([]);
  });

  it("a pause that started yesterday and is still open: today is paused and yesterday is not a miss", () => {
    const p = computeProgress({ challenge: challenge(), mustDos: two, ticks: tick(["a"], ["2026-12-01", "2026-12-02", "2026-12-03"]), pauses: [{ start_day: "2026-12-04", end_day: null }], today: "2026-12-05" });
    expect(p.status).toBe("paused");
    expect(p.dayNumber).toBeNull();
    expect(p.pausedSince).toBe("2026-12-04");
    expect(p.attempts).toEqual([]);
    expect(p.currentStart).toBe("2026-12-01");
    expect(p.yesterday).toMatchObject({ paused: true, missing: [], fixable: false });
  });

  it("after resuming, the count carries on from where it was", () => {
    const p = computeProgress({ challenge: challenge(), mustDos: two, ticks: tick(["a"], ["2026-12-01", "2026-12-02", "2026-12-03"]), pauses: [{ start_day: "2026-12-04", end_day: "2026-12-04" }], today: "2026-12-05" });
    expect(p.status).toBe("active");
    expect(p.dayNumber).toBe(4);
  });

  it("a pause that starts today pauses today", () => {
    const p = computeProgress({ challenge: challenge(), mustDos: two, ticks: [], pauses: [{ start_day: "2026-12-01", end_day: null }], today: "2026-12-01" });
    expect(p.status).toBe("paused");
    expect(p.pausedSince).toBe("2026-12-01");
  });
});

describe("must-dos added and removed mid-challenge", () => {
  it("a must-do added on a later day is only required from that day", () => {
    const p = computeProgress({
      challenge: challenge(),
      mustDos: [mustDo("a"), mustDo("b", { added_on: "2026-12-03" })],
      ticks: [...tick(["a"], ["2026-12-01", "2026-12-02", "2026-12-03"]), ...tick(["b"], ["2026-12-03"])],
      pauses: [],
      today: "2026-12-04",
    });
    expect(p.dayNumber).toBe(4);
    expect(p.today.total).toBe(2);
  });

  it("a must-do removed on a day is still required on earlier days and not from that day", () => {
    const mustDos = [mustDo("a"), mustDo("b", { removed_on: "2026-12-03" })];
    // b was ticked on the 1st and 2nd, not on the 3rd or later: fine, it was no longer required.
    const p = computeProgress({ challenge: challenge(), mustDos, ticks: [...tick(["a", "b"], ["2026-12-01", "2026-12-02"]), ...tick(["a"], ["2026-12-03"])], pauses: [], today: "2026-12-04" });
    expect(p.dayNumber).toBe(4);
    expect(p.today.total).toBe(1);
    // Before it was removed, a missing b would have reset.
    const q = computeProgress({ challenge: challenge(), mustDos, ticks: tick(["a"], ["2026-12-01", "2026-12-02", "2026-12-03"]), pauses: [], today: "2026-12-04" });
    expect(q.attempts[0]).toMatchObject({ endDay: "2026-12-01", outcome: "reset" });
  });
});

describe("starting in the past", () => {
  it("credits the days before it was added: someone whose challenge began 11 days ago starts on day 12", () => {
    const p = computeProgress({
      challenge: challenge({ start_date: "2026-12-01", tracked_from: "2026-12-12" }),
      mustDos: [mustDo("a", { added_on: "2026-12-12" })],
      ticks: [],
      pauses: [],
      today: "2026-12-12",
    });
    expect(p.dayNumber).toBe(12);
    expect(p.currentStart).toBe("2026-12-01");
    expect(p.yesterday).toBeNull(); // nothing tracked before tracked_from
  });

  it("then judges days from the day it was added", () => {
    const p = computeProgress({
      challenge: challenge({ start_date: "2026-12-01", tracked_from: "2026-12-12" }),
      mustDos: [mustDo("a", { added_on: "2026-12-12" })],
      ticks: tick(["a"], ["2026-12-12"]),
      pauses: [],
      today: "2026-12-14",
    });
    // 11 credited days and the 12th done make 12; the 13th was missed, so the attempt ended there.
    expect(p.attempts).toEqual([{ startDay: "2026-12-01", endDay: "2026-12-13", days: 12, outcome: "reset" }]);
    expect(p.dayNumber).toBe(1);
  });

  it("refuses a start date so far back that the challenge would already be finished", () => {
    expect(startDateProblem({ start_date: "2026-11-01", length_days: 30, today: "2026-12-05" })).not.toBeNull();
    expect(startDateProblem({ start_date: "2026-11-06", length_days: 30, today: "2026-12-05" })).toBeNull();
    expect(startDateProblem({ start_date: "2026-12-05", length_days: 30, today: "2026-12-05" })).toBeNull();
  });
});

describe("finishing", () => {
  it("completes on the last day, and the walk stops there", () => {
    const p = computeProgress({ challenge: challenge({ length_days: 3 }), mustDos: [mustDo("a")], ticks: tick(["a"], ["2026-12-01", "2026-12-02", "2026-12-03"]), pauses: [], today: "2026-12-06" });
    expect(p.status).toBe("completed");
    expect(p.completedOn).toBe("2026-12-03");
    expect(p.attempts).toEqual([{ startDay: "2026-12-01", endDay: "2026-12-03", days: 3, outcome: "completed" }]);
    expect(p.dayNumber).toBeNull();
  });

  it("completes today when the last day is fully ticked, and not before it is", () => {
    const base = { challenge: challenge({ length_days: 3 }), mustDos: [mustDo("a"), mustDo("b")], pauses: [] as ProgressPause[], today: "2026-12-03" };
    const before = computeProgress({ ...base, ticks: [...tick(["a", "b"], ["2026-12-01", "2026-12-02"]), ...tick(["a"], ["2026-12-03"])] });
    expect(before.status).toBe("active");
    expect(before.dayNumber).toBe(3);
    const done = computeProgress({ ...base, ticks: tick(["a", "b"], ["2026-12-01", "2026-12-02", "2026-12-03"]) });
    expect(done.status).toBe("completed");
    expect(done.completedOn).toBe("2026-12-03");
  });

  it("a miss before the end sends it back, so it is not completed", () => {
    const p = computeProgress({ challenge: challenge({ length_days: 3 }), mustDos: [mustDo("a")], ticks: tick(["a"], ["2026-12-01", "2026-12-03"]), pauses: [], today: "2026-12-04" });
    expect(p.status).toBe("active");
    expect(p.attempts[0]).toMatchObject({ outcome: "reset", days: 1 });
  });
});

describe("ended, upcoming and empty", () => {
  it("ended by the person: the walk stops and the attempt is listed as ended", () => {
    const p = computeProgress({ challenge: challenge({ ended_on: "2026-12-04" }), mustDos: [mustDo("a")], ticks: tick(["a"], ["2026-12-01", "2026-12-02", "2026-12-03"]), pauses: [], today: "2026-12-10" });
    expect(p.status).toBe("ended");
    expect(p.dayNumber).toBeNull();
    expect(p.attempts).toEqual([{ startDay: "2026-12-01", endDay: "2026-12-04", days: 3, outcome: "ended" }]);
  });

  it("a start date in the future is upcoming", () => {
    const p = computeProgress({ challenge: challenge({ start_date: "2026-12-20", tracked_from: "2026-12-20" }), mustDos: [mustDo("a", { added_on: "2026-12-10" })], ticks: [], pauses: [], today: "2026-12-10" });
    expect(p.status).toBe("upcoming");
    expect(p.dayNumber).toBeNull();
  });

  it("with no must-dos no day is a miss, and the day number still moves on", () => {
    const p = computeProgress({ challenge: challenge(), mustDos: [], ticks: [], pauses: [], today: "2026-12-05" });
    expect(p.status).toBe("active");
    expect(p.today).toEqual({ done: 0, total: 0 });
    expect(p.attempts).toEqual([]);
    // Nothing was required, so no day was completed either.
    expect(p.dayNumber).toBe(1);
  });
});

describe("what can be changed", () => {
  const c = { time_zone: TZ, tracked_from: "2026-12-01" };
  const m = mustDo("a");
  it("allows today and yesterday only", () => {
    expect(canChangeTick({ day: "2026-12-10", today: "2026-12-10", trackedFrom: c.tracked_from, mustDo: m })).toBeNull();
    expect(canChangeTick({ day: "2026-12-09", today: "2026-12-10", trackedFrom: c.tracked_from, mustDo: m })).toBeNull();
    expect(canChangeTick({ day: "2026-12-08", today: "2026-12-10", trackedFrom: c.tracked_from, mustDo: m })).not.toBeNull();
    expect(canChangeTick({ day: "2026-12-11", today: "2026-12-10", trackedFrom: c.tracked_from, mustDo: m })).not.toBeNull();
  });
  it("refuses days before tracking started and days the must-do was not required", () => {
    expect(canChangeTick({ day: "2026-12-01", today: "2026-12-02", trackedFrom: "2026-12-02", mustDo: m })).not.toBeNull();
    expect(canChangeTick({ day: "2026-12-09", today: "2026-12-10", trackedFrom: c.tracked_from, mustDo: mustDo("b", { added_on: "2026-12-10" }) })).not.toBeNull();
    expect(canChangeTick({ day: "2026-12-10", today: "2026-12-10", trackedFrom: c.tracked_from, mustDo: mustDo("b", { removed_on: "2026-12-10" }) })).not.toBeNull();
  });
});

describe("the day turns over at local midnight in the challenge's zone", () => {
  const at = (iso: string) => todayIn(TZ, new Date(iso));
  it("just before and after midnight in New York", () => {
    expect(at("2026-12-10T04:59:59Z")).toBe("2026-12-09");
    expect(at("2026-12-10T05:00:00Z")).toBe("2026-12-10");
  });
  it("on the day clocks go forward (2026-03-08) and back (2026-11-01)", () => {
    expect(at("2026-03-08T04:59:59Z")).toBe("2026-03-07");
    expect(at("2026-03-08T05:00:00Z")).toBe("2026-03-08");
    expect(at("2026-03-09T03:59:59Z")).toBe("2026-03-08"); // the 8th is only 23 hours long
    expect(at("2026-03-09T04:00:00Z")).toBe("2026-03-09");
    expect(at("2026-11-01T03:59:59Z")).toBe("2026-10-31");
    expect(at("2026-11-01T04:00:00Z")).toBe("2026-11-01");
    expect(at("2026-11-02T04:59:59Z")).toBe("2026-11-01"); // the 1st is 25 hours long
    expect(at("2026-11-02T05:00:00Z")).toBe("2026-11-02");
  });
  it("drives the day number: a late-evening tick still belongs to the same local day", () => {
    const ticks = tick(["a"], ["2026-11-01"]);
    const evening = computeProgress({ challenge: challenge({ start_date: "2026-11-01", tracked_from: "2026-11-01" }), mustDos: [mustDo("a", { added_on: "2026-11-01" })], ticks, pauses: [], today: at("2026-11-02T04:30:00Z") });
    expect(evening.dayNumber).toBe(1); // still the 1st in New York, today is not finished yet
    expect(evening.today).toEqual({ done: 1, total: 1 });
    const morning = computeProgress({ challenge: challenge({ start_date: "2026-11-01", tracked_from: "2026-11-01" }), mustDos: [mustDo("a", { added_on: "2026-11-01" })], ticks, pauses: [], today: at("2026-11-02T05:30:00Z") });
    expect(morning.dayNumber).toBe(2);
  });
});
