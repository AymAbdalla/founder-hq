import { describe, expect, it } from "vitest";
import { earlyRound, focusTotals, parseRound } from "@/lib/focus/input";

// The saved focus log (plan docs/plans/focus-timer.md, slice 67): what the server accepts from
// a browser as one finished round, and how a day's rounds add up.
const MIN = 60_000;
const NOW = Date.UTC(2026, 0, 12, 15, 0, 0);
const ID = "3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b";
const ITEM = "9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d";
const round = (over: Record<string, unknown> = {}) => ({ id: ID, itemId: ITEM, startedAt: NOW - 26 * MIN, endedAt: NOW - MIN, planned: 25, minutes: 25, ended: "break", ...over });

describe("a round sent by a browser", () => {
  it("is taken when it is whole", () => {
    expect(parseRound(round(), NOW)).toEqual(round());
    expect(parseRound(round({ itemId: null }), NOW)?.itemId).toBeNull();
    expect(parseRound(round({ minutes: 13, ended: "stopped" }), NOW)?.minutes).toBe(13);
    expect(parseRound(round({ startedAt: NOW - 40 * MIN, minutes: 38 }), NOW)?.minutes).toBe(38);
  });
  it("is refused when a field is missing or the wrong kind", () => {
    for (const bad of [null, "x", [], {}, round({ id: "nope" }), round({ itemId: "nope" }), round({ startedAt: "then" }), round({ minutes: 2.5 }), round({ ended: "bored" }), round({ planned: 3 }), round({ planned: 121 })]) {
      expect(parseRound(bad, NOW)).toBeNull();
    }
  });
  it("is refused when it claims more minutes than passed, none at all, or more than ten hours", () => {
    expect(parseRound(round({ minutes: 40 }), NOW)).toBeNull();
    expect(parseRound(round({ minutes: 0 }), NOW)).toBeNull();
    expect(parseRound(round({ startedAt: NOW - 700 * MIN, minutes: 601 }), NOW)).toBeNull();
    expect(parseRound(round({ endedAt: NOW - 27 * MIN }), NOW)).toBeNull();
  });
  it("is refused when it ended in the future or more than a week ago", () => {
    expect(parseRound(round({ startedAt: NOW, endedAt: NOW + 30 * MIN }), NOW)).toBeNull();
    const old = NOW - 8 * 24 * 60 * MIN;
    expect(parseRound(round({ startedAt: old - 25 * MIN, endedAt: old }), NOW)).toBeNull();
  });
  it("a round that ended with a break or with no answer ran its whole planned time", () => {
    expect(parseRound(round({ minutes: 12 }), NOW)).toBeNull();
    expect(parseRound(round({ minutes: 12, ended: "no_answer" }), NOW)).toBeNull();
  });
});

describe("a day's focus", () => {
  it("adds up today's minutes in the person's own time zone and counts whole rounds", () => {
    const rows = [
      { ended_at: "2026-01-12T14:00:00Z", focus_minutes: 25, planned_minutes: 25 },
      { ended_at: "2026-01-12T16:00:00Z", focus_minutes: 38, planned_minutes: 25 },
      { ended_at: "2026-01-12T17:00:00Z", focus_minutes: 13, planned_minutes: 25 },
      // Late evening in New York is already the 13th in UTC.
      { ended_at: "2026-01-13T03:30:00Z", focus_minutes: 50, planned_minutes: 50 },
      { ended_at: "2026-01-11T20:00:00Z", focus_minutes: 45, planned_minutes: 45 },
    ];
    expect(focusTotals(rows, "America/New_York", "2026-01-12")).toEqual({ minutes: 126, rounds: 3 });
    expect(focusTotals(rows, "UTC", "2026-01-12")).toEqual({ minutes: 76, rounds: 2 });
    expect(focusTotals([], "UTC", "2026-01-12")).toEqual({ minutes: 0, rounds: 0 });
  });
});

describe("a round from a browser whose clock is ahead", () => {
  it("waits for a later try when the real time will catch up within a day", () => {
    expect(earlyRound(round({ startedAt: NOW - 15 * MIN, endedAt: NOW + 10 * MIN }), NOW)).toBe("wait");
    expect(earlyRound(round({ startedAt: NOW + 20 * 60 * MIN, endedAt: NOW + 21 * 60 * MIN }), NOW)).toBe("wait");
  });
  it("is given up on when the clock is more than a day ahead", () => {
    expect(earlyRound(round({ startedAt: NOW + 3 * 24 * 60 * MIN, endedAt: NOW + 3 * 24 * 60 * MIN + 26 * MIN }), NOW)).toBe("far");
  });
  it("is not early when it is taken as it is, or is wrong in some other way", () => {
    expect(earlyRound(round(), NOW)).toBeNull();
    expect(earlyRound(round({ startedAt: NOW - 22 * MIN, endedAt: NOW + 4 * MIN }), NOW)).toBeNull();
    expect(earlyRound(round({ startedAt: NOW - 15 * MIN, endedAt: NOW + 10 * MIN, minutes: 0 }), NOW)).toBeNull();
    expect(earlyRound(round({ endedAt: NOW - 8 * 24 * 60 * MIN }), NOW)).toBeNull();
    for (const bad of [null, "x", [], {}]) expect(earlyRound(bad, NOW)).toBeNull();
  });
});
