import { describe, expect, it } from "vitest";
import {
  ASK_AGAIN_MS,
  askedMinutes,
  breakMinutes,
  clockText,
  extraMs,
  initialFocus,
  leftMs,
  nextRound,
  parseStored,
  pause,
  plusText,
  powerThrough,
  resume,
  setItem,
  setSound,
  setSplit,
  skipBreak,
  start,
  stop,
  takeBreak,
  tick,
  type FocusEvent,
  type FocusState,
} from "@/lib/focus/timer";

// The focus timer's rules (plan docs/plans/focus-timer.md, slice 66). Everything is worked out
// from moments in time, never from counting seconds, so a reload or a sleeping laptop gives the
// same answer as a tab that stayed awake.
const MIN = 60_000;
const T0 = Date.UTC(2026, 0, 5, 9, 0, 0);
const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const task = { id: "33333333-3333-4333-8333-333333333333", title: "Sew the sample tent" };

const running = (): FocusState => start({ ...initialFocus(), item: task }, T0, ID).state;
const kinds = (events: FocusEvent[]) => events.map((e) => e.type);
const rounds = (events: FocusEvent[]) => events.flatMap((e) => (e.type === "round" ? [e.round] : []));

describe("starting and counting down", () => {
  it("starts idle at 25 and 5 with the sound on", () => {
    expect(initialFocus()).toMatchObject({ phase: "idle", focus: 25, rest: 5, sound: true, round: 1, item: null });
  });
  it("a started round ends 25 minutes later, whatever happens in between", () => {
    const s = running();
    expect(s).toMatchObject({ phase: "focus", roundId: ID, startedAt: T0, endsAt: T0 + 25 * MIN });
    expect(leftMs(s, T0 + 10 * MIN)).toBe(15 * MIN);
    // Nothing was ticked for 24 minutes (a sleeping laptop): the answer is the same.
    expect(tick(s, T0 + 24 * MIN).state.phase).toBe("focus");
    expect(leftMs(s, T0 + 24 * MIN)).toBe(MIN);
  });
  it("the split can only be changed while idle, and odd numbers are pulled into range", () => {
    expect(setSplit(initialFocus(), 45, 15, false)).toMatchObject({ focus: 45, rest: 15, custom: false });
    expect(setSplit(initialFocus(), 500, 0, true)).toMatchObject({ focus: 120, rest: 1, custom: true });
    expect(setSplit(initialFocus(), Number.NaN, 2.6, true)).toMatchObject({ focus: 25, rest: 3 });
    expect(setSplit(running(), 50, 10, false)).toMatchObject({ focus: 25, rest: 5 });
  });
  it("a pause keeps the time left and a resume carries on from it", () => {
    const paused = pause(running(), T0 + 5 * MIN);
    expect(leftMs(paused, T0 + 50 * MIN)).toBe(20 * MIN);
    expect(tick(paused, T0 + 50 * MIN).state.phase).toBe("focus");
    const again = resume(paused, T0 + 50 * MIN);
    expect(again.endsAt).toBe(T0 + 70 * MIN);
    expect(leftMs(again, T0 + 60 * MIN)).toBe(10 * MIN);
  });
});

describe("when focus time is up", () => {
  it("asks, and does not start the break or log anything by itself", () => {
    const { state, events } = tick(running(), T0 + 25 * MIN + 1000);
    expect(state).toMatchObject({ phase: "over", overAt: T0 + 25 * MIN, askedAt: T0 + 25 * MIN });
    expect(kinds(events)).toEqual(["ask"]);
    expect(extraMs(state, T0 + 27 * MIN)).toBe(2 * MIN);
  });
  it("Take the break logs the round with the minutes spent answering, and starts the break", () => {
    const over = tick(running(), T0 + 25 * MIN).state;
    const { state, events } = takeBreak(over, T0 + 28 * MIN + 30_000);
    expect(state).toMatchObject({ phase: "break", endsAt: T0 + 33 * MIN + 30_000, askedAt: null });
    expect(rounds(events)).toEqual([{ id: ID, itemId: task.id, startedAt: T0, endedAt: T0 + 28 * MIN + 30_000, planned: 25, minutes: 28, ended: "break" }]);
    expect(kinds(events)).toEqual(["round", "break"]);
  });
  it("Power through closes the pop-up, keeps counting, and asks again 10 minutes later", () => {
    const over = tick(running(), T0 + 25 * MIN).state;
    const going = powerThrough(over, T0 + 26 * MIN);
    expect(going).toMatchObject({ phase: "over", askedAt: null, askAt: T0 + 26 * MIN + ASK_AGAIN_MS });
    expect(tick(going, T0 + 35 * MIN).events).toEqual([]);
    const asked = tick(going, T0 + 36 * MIN + 500);
    expect(asked.state.askedAt).toBe(T0 + 36 * MIN);
    expect(asked.events).toEqual([{ type: "ask-again", minutes: 36 }]);
    // The break taken then logs every minute worked.
    expect(rounds(takeBreak(asked.state, T0 + 37 * MIN).events)[0]).toMatchObject({ minutes: 37, ended: "break" });
  });
  it("no answer for 10 minutes stops the timer and counts only up to when the pop-up appeared", () => {
    const over = tick(running(), T0 + 25 * MIN).state;
    expect(tick(over, T0 + 34 * MIN + 59_000).state.phase).toBe("over");
    const { state, events } = tick(over, T0 + 35 * MIN);
    expect(state).toMatchObject({ phase: "idle", round: 1, askedAt: null });
    expect(state.note).toBe("No answer for 10 minutes, so the timer stopped. Logged 25 min.");
    expect(rounds(events)).toEqual([{ id: ID, itemId: task.id, startedAt: T0, endedAt: T0 + 25 * MIN, planned: 25, minutes: 25, ended: "no_answer" }]);
  });
  it("after powering through, a second pop-up left unanswered logs up to that pop-up", () => {
    const going = powerThrough(tick(running(), T0 + 25 * MIN).state, T0 + 25 * MIN);
    const { state, events } = tick(going, T0 + 3 * 60 * MIN);
    expect(state.phase).toBe("idle");
    expect(rounds(events)).toEqual([{ id: ID, itemId: task.id, startedAt: T0, endedAt: T0 + 35 * MIN, planned: 25, minutes: 35, ended: "no_answer" }]);
  });
  it("a laptop that slept for hours past the end logs the planned time, not the hours", () => {
    const { state, events } = tick(running(), T0 + 9 * 60 * MIN);
    expect(state.phase).toBe("idle");
    expect(rounds(events)[0]).toMatchObject({ minutes: 25, endedAt: T0 + 25 * MIN, ended: "no_answer" });
  });
});

describe("breaks and rounds", () => {
  const onBreak = () => takeBreak(tick(running(), T0 + 25 * MIN).state, T0 + 25 * MIN).state;
  it("the break ends with a ping and waits: the next round starts only when asked", () => {
    const { state, events } = tick(onBreak(), T0 + 30 * MIN);
    expect(state).toMatchObject({ phase: "breakdone", round: 2 });
    expect(kinds(events)).toEqual(["break-over"]);
    expect(tick(state, T0 + 5 * 60 * MIN)).toEqual({ state, events: [] });
    const next = nextRound(state, T0 + 40 * MIN, ID2).state;
    expect(next).toMatchObject({ phase: "focus", round: 2, roundId: ID2, startedAt: T0 + 40 * MIN, endsAt: T0 + 65 * MIN });
  });
  it("Skip break goes straight to waiting for the next round", () => {
    expect(skipBreak(onBreak()).state).toMatchObject({ phase: "breakdone", round: 2 });
  });
  it("every fourth break is three times longer", () => {
    expect([1, 2, 3, 4, 5, 8].map((round) => breakMinutes({ ...initialFocus(), round }))).toEqual([5, 5, 5, 15, 5, 15]);
    expect(breakMinutes({ ...initialFocus(), rest: 15, round: 4 })).toBe(45);
  });
});

describe("stopping", () => {
  it("a round stopped early logs the minutes done, with pauses left out", () => {
    const paused = pause(running(), T0 + 12 * MIN + 40_000);
    const again = resume(paused, T0 + 30 * MIN);
    const { state, events } = stop(again, T0 + 31 * MIN);
    expect(state).toMatchObject({ phase: "idle", round: 1 });
    expect(rounds(events)).toEqual([{ id: ID, itemId: task.id, startedAt: T0, endedAt: T0 + 31 * MIN, planned: 25, minutes: 13, ended: "stopped" }]);
  });
  it("a round stopped inside its first minute logs nothing", () => {
    expect(stop(running(), T0 + 40_000).events).toEqual([]);
  });
  it("stopping after time is up logs the whole round", () => {
    const over = tick(running(), T0 + 25 * MIN).state;
    expect(rounds(stop(over, T0 + 27 * MIN).events)[0]).toMatchObject({ minutes: 27, ended: "stopped" });
  });
  it("stopping on a break or after it logs nothing more", () => {
    const onBreak = takeBreak(tick(running(), T0 + 25 * MIN).state, T0 + 25 * MIN).state;
    expect(stop(onBreak, T0 + 26 * MIN)).toMatchObject({ state: { phase: "idle" }, events: [] });
  });
  it("a round with no task is logged with no task", () => {
    const s = tick(start(initialFocus(), T0, ID).state, T0 + 25 * MIN).state;
    expect(rounds(takeBreak(s, T0 + 25 * MIN).events)[0].itemId).toBeNull();
  });
});

describe("words on the clock", () => {
  it("counts down by whole seconds and up with a plus", () => {
    expect(clockText(25 * MIN)).toBe("25:00");
    expect(clockText(59_001)).toBe("01:00");
    expect(clockText(-5)).toBe("00:00");
    expect(plusText(0)).toBe("+00:00");
    expect(plusText(5 * MIN + 35_999)).toBe("+05:35");
  });
});

describe("what a browser had stored", () => {
  it("comes back as it was", () => {
    const s = running();
    expect(parseStored(JSON.stringify(s))).toEqual(s);
  });
  it("falls back to a fresh timer for anything that is not a timer", () => {
    for (const bad of [null, "", "{", "[]", '"x"', JSON.stringify({ phase: "focus" }), JSON.stringify({ ...running(), endsAt: "soon" }), JSON.stringify({ ...running(), phase: "nap" })]) {
      expect(parseStored(bad)).toEqual(initialFocus());
    }
  });
  it("keeps only a task with a real id and a short title", () => {
    const odd = { ...initialFocus(), item: { id: "not-an-id", title: "x" } };
    expect(parseStored(JSON.stringify(odd)).item).toBeNull();
    const long = { ...initialFocus(), item: { id: task.id, title: "t".repeat(900) } };
    expect(parseStored(JSON.stringify(long)).item?.title).toHaveLength(200);
  });
});

describe("the task and the sound", () => {
  it("a task is chosen before a round, not during one", () => {
    const idle = setItem(initialFocus(), { id: task.id, title: "t".repeat(900) });
    expect(idle.item).toEqual({ id: task.id, title: "t".repeat(200) });
    expect(setItem(idle, null).item).toBeNull();
    expect(setItem(initialFocus(), { id: "nope", title: "x" }).item).toBeNull();
    const s = running();
    expect(setItem(s, null)).toBe(s);
  });
  it("sound can be switched at any time", () => {
    expect(setSound(running(), false).sound).toBe(false);
    expect(setSound(initialFocus(), false).sound).toBe(false);
  });
  it("the pop-up names the minutes done when it appeared", () => {
    const s = running();
    const first = tick(s, s.endsAt + 3 * MIN).state;
    expect(askedMinutes(first)).toBe(first.focus);
    const again = tick(powerThrough(first, s.endsAt + 3 * MIN), s.endsAt + 13 * MIN + 5).state;
    expect(askedMinutes(again)).toBe(first.focus + 13);
  });
});
