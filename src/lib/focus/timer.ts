// The focus timer's rules, with no screen and no clock of their own: every function is given
// the moment "now" and hands back the next state plus what happened. The timer keeps moments
// (when the phase ends, when the pop-up appeared), never a count of seconds, so a reload, a
// second tab or a sleeping laptop all work out the same answer.

export type FocusPhase = "idle" | "focus" | "over" | "break" | "breakdone";
export type FocusItem = { id: string; title: string };
export type FocusState = {
  phase: FocusPhase;
  // The split, in minutes.
  focus: number;
  rest: number;
  // True when the split is the person's own, not one of the offered ones.
  custom: boolean;
  sound: boolean;
  item: FocusItem | null;
  // Which round this is, counting from 1.
  round: number;
  // The id the round will be logged under, chosen when it starts, so the same round sent twice
  // (two tabs, a retry) is stored once.
  roundId: string | null;
  startedAt: number;
  // focus and break: the moment the phase ends, while it is not paused.
  endsAt: number;
  // The length of the phase, in milliseconds.
  total: number;
  // Paused: the time that was left. Null while running.
  left: number | null;
  // over: the moment focus time ran out.
  overAt: number;
  // over: the moment the pop-up now on screen appeared. Null when it has been answered.
  askedAt: number | null;
  // over, after Power through: the moment to ask again.
  askAt: number;
  // A line to show after the timer stopped itself.
  note: string;
};

export type RoundEnd = "break" | "stopped" | "no_answer";
// One round of focus, as it is logged.
export type FocusRound = { id: string; itemId: string | null; startedAt: number; endedAt: number; planned: number; minutes: number; ended: RoundEnd };
export type FocusEvent =
  | { type: "ask"; minutes: number }
  | { type: "ask-again"; minutes: number }
  | { type: "no-answer"; minutes: number }
  | { type: "break"; minutes: number; nudge: string }
  | { type: "break-over" }
  | { type: "round"; round: FocusRound }
  // A finished round the server will never take. `clock` when this device's clock is the reason.
  | { type: "unsaved"; clock: boolean };
export type FocusStep = { state: FocusState; events: FocusEvent[] };

const MIN = 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isFocusId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
// After Power through, ask again this long later. A pop-up left unanswered this long stops the timer.
export const ASK_AGAIN_MS = 10 * MIN;
export const LONG_BREAK_EVERY = 4;
export const LONG_BREAK_TIMES = 3;
export const SPLITS: readonly { focus: number; rest: number; words: string }[] = [
  { focus: 25, rest: 5, words: "Classic. Easy to start." },
  { focus: 45, rest: 15, words: "Long stretch, real rest." },
  { focus: 50, rest: 10, words: "Deep work." },
];
export const FOCUS_RANGE = { min: 5, max: 120 } as const;
export const REST_RANGE = { min: 1, max: 60 } as const;
export const ITEM_TITLE_MAX = 200;
// No round is logged as longer than this many minutes.
export const ROUND_MAX_MINUTES = 600;
export const NUDGES = ["Stand up and stretch.", "Drink some water.", "Walk to the window and back.", "Roll your shoulders and look far away."] as const;

export function initialFocus(): FocusState {
  return { phase: "idle", focus: 25, rest: 5, custom: false, sound: true, item: null, round: 1, roundId: null, startedAt: 0, endsAt: 0, total: 0, left: null, overAt: 0, askedAt: null, askAt: 0, note: "" };
}

const whole = (value: number, range: { min: number; max: number }, fallback: number) =>
  Number.isFinite(value) ? Math.min(range.max, Math.max(range.min, Math.round(value))) : fallback;

// Time left in a focus or break phase.
export function leftMs(state: FocusState, now: number): number {
  if (state.phase !== "focus" && state.phase !== "break") return 0;
  return Math.max(0, state.left ?? state.endsAt - now);
}
// Time worked past the planned end.
export function extraMs(state: FocusState, now: number): number {
  return state.phase === "over" ? Math.max(0, now - state.overAt) : 0;
}
export function breakMinutes(state: Pick<FocusState, "rest" | "round">): number {
  return state.round % LONG_BREAK_EVERY === 0 ? state.rest * LONG_BREAK_TIMES : state.rest;
}
const two = (n: number) => String(n).padStart(2, "0");
export function clockText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}
export function plusText(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `+${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}

export function setSplit(state: FocusState, focus: number, rest: number, custom: boolean): FocusState {
  if (state.phase !== "idle") return state;
  return { ...state, focus: whole(focus, FOCUS_RANGE, 25), rest: whole(rest, REST_RANGE, 5), custom };
}

// The task a round is for. It can change before a round starts, not during one, so a logged
// round always names the task it was started on.
export function setItem(state: FocusState, item: FocusItem | null): FocusState {
  if (state.phase !== "idle" && state.phase !== "breakdone") return state;
  if (item === null) return { ...state, item: null };
  if (!isFocusId(item.id) || typeof item.title !== "string") return state;
  return { ...state, item: { id: item.id, title: item.title.slice(0, ITEM_TITLE_MAX) } };
}
export function setSound(state: FocusState, sound: boolean): FocusState {
  return { ...state, sound };
}
// Minutes of focus the pop-up on screen is asking about.
export function askedMinutes(state: FocusState): number {
  return state.phase === "over" && state.askedAt !== null ? state.focus + Math.floor(Math.max(0, state.askedAt - state.overAt) / MIN) : state.focus;
}

function beginFocus(state: FocusState, now: number, roundId: string): FocusState {
  const total = state.focus * MIN;
  return { ...state, phase: "focus", roundId, startedAt: now, endsAt: now + total, total, left: null, overAt: 0, askedAt: null, askAt: 0, note: "" };
}
export function start(state: FocusState, now: number, roundId: string): FocusStep {
  if (state.phase !== "idle") return { state, events: [] };
  return { state: beginFocus({ ...state, round: 1 }, now, roundId), events: [] };
}
export function nextRound(state: FocusState, now: number, roundId: string): FocusStep {
  if (state.phase !== "breakdone") return { state, events: [] };
  return { state: beginFocus(state, now, roundId), events: [] };
}

export function pause(state: FocusState, now: number): FocusState {
  if (state.phase !== "focus" || state.left !== null) return state;
  return { ...state, left: Math.max(0, state.endsAt - now) };
}
export function resume(state: FocusState, now: number): FocusState {
  if (state.phase !== "focus" || state.left === null) return state;
  return { ...state, endsAt: now + state.left, left: null };
}

function round(state: FocusState, endedAt: number, minutes: number, ended: RoundEnd): FocusEvent[] {
  if (!state.roundId) return [];
  const capped = Math.min(ROUND_MAX_MINUTES, Math.max(0, Math.floor(minutes)));
  return [{ type: "round", round: { id: state.roundId, itemId: state.item?.id ?? null, startedAt: state.startedAt, endedAt, planned: state.focus, minutes: capped, ended } }];
}
const idle = (state: FocusState, note = ""): FocusState => ({ ...state, phase: "idle", round: 1, roundId: null, left: null, askedAt: null, note });
// Minutes of focus when the pop-up is answered (or was left) at `at`.
const worked = (state: FocusState, at: number) => state.focus + Math.floor(Math.max(0, at - state.overAt) / MIN);

export function takeBreak(state: FocusState, now: number): FocusStep {
  if (state.phase !== "over") return { state, events: [] };
  const minutes = breakMinutes(state);
  const total = minutes * MIN;
  const nudge = NUDGES[(state.round - 1) % NUDGES.length];
  return {
    state: { ...state, phase: "break", endsAt: now + total, total, left: null, askedAt: null },
    events: [...round(state, now, worked(state, now), "break"), { type: "break", minutes, nudge }],
  };
}
export function powerThrough(state: FocusState, now: number): FocusState {
  if (state.phase !== "over" || state.askedAt === null) return state;
  return { ...state, askedAt: null, askAt: now + ASK_AGAIN_MS };
}
export function skipBreak(state: FocusState): FocusStep {
  if (state.phase !== "break") return { state, events: [] };
  return { state: { ...state, phase: "breakdone", round: state.round + 1, left: null }, events: [] };
}
// Stop, from anywhere. A round under way is logged with the minutes done, if there is at least one.
export function stop(state: FocusState, now: number): FocusStep {
  if (state.phase === "focus") {
    const minutes = Math.floor((state.total - leftMs(state, now)) / MIN);
    return { state: idle(state), events: minutes >= 1 ? round(state, now, minutes, "stopped") : [] };
  }
  if (state.phase === "over") return { state: idle(state), events: round(state, now, worked(state, now), "stopped") };
  return { state: idle(state), events: [] };
}

// Moves the timer on to `now`. Several things can have come due while nothing was looking (a
// sleeping laptop), so it keeps going until nothing more is due.
export function tick(state: FocusState, now: number): FocusStep {
  const events: FocusEvent[] = [];
  let s = state;
  for (let guard = 0; guard < 8; guard++) {
    if (s.phase === "focus" && s.left === null && now >= s.endsAt) {
      s = { ...s, phase: "over", overAt: s.endsAt, askedAt: s.endsAt, askAt: 0 };
      events.push({ type: "ask", minutes: s.focus });
    } else if (s.phase === "over" && s.askedAt !== null && now - s.askedAt >= ASK_AGAIN_MS) {
      const minutes = Math.min(ROUND_MAX_MINUTES, worked(s, s.askedAt));
      events.push(...round(s, s.askedAt, minutes, "no_answer"), { type: "no-answer", minutes });
      s = idle(s, `No answer for 10 minutes, so the timer stopped. Logged ${minutes} min.`);
    } else if (s.phase === "over" && s.askedAt === null && now >= s.askAt) {
      s = { ...s, askedAt: s.askAt };
      events.push({ type: "ask-again", minutes: worked(s, s.askAt) });
    } else if (s.phase === "break" && now >= s.endsAt) {
      s = { ...s, phase: "breakdone", round: s.round + 1, left: null };
      events.push({ type: "break-over" });
    } else break;
  }
  return { state: s, events };
}

const PHASES: readonly FocusPhase[] = ["idle", "focus", "over", "break", "breakdone"];

// What a browser had stored, checked field by field. Anything that is not a whole timer gives
// a fresh one: stored text is never trusted to have the right shape.
export function parseStored(text: string | null): FocusState {
  const fresh = initialFocus();
  if (!text) return fresh;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fresh;
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fresh;
  const v = raw as Record<string, unknown>;
  const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  const ok =
    PHASES.includes(v.phase as FocusPhase) &&
    [v.focus, v.rest, v.round, v.startedAt, v.endsAt, v.total, v.overAt, v.askAt].every(num) &&
    (v.left === null || num(v.left)) &&
    (v.askedAt === null || num(v.askedAt)) &&
    (v.roundId === null || isFocusId(v.roundId)) &&
    typeof v.custom === "boolean" &&
    typeof v.sound === "boolean" &&
    typeof v.note === "string";
  if (!ok) return fresh;
  const item = v.item as { id?: unknown; title?: unknown } | null;
  return {
    phase: v.phase as FocusPhase,
    focus: whole(v.focus as number, FOCUS_RANGE, 25),
    rest: whole(v.rest as number, REST_RANGE, 5),
    custom: v.custom as boolean,
    sound: v.sound as boolean,
    item: item && typeof item === "object" && isFocusId(item.id) && typeof item.title === "string" ? { id: item.id, title: item.title.slice(0, ITEM_TITLE_MAX) } : null,
    round: Math.max(1, Math.floor(v.round as number)),
    roundId: v.roundId as string | null,
    startedAt: v.startedAt as number,
    endsAt: v.endsAt as number,
    total: v.total as number,
    left: v.left as number | null,
    overAt: v.overAt as number,
    askedAt: v.askedAt as number | null,
    askAt: v.askAt as number,
    note: (v.note as string).slice(0, 200),
  };
}
