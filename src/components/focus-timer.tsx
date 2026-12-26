"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { focusTasksAction, logFocusAction } from "@/app/(hq)/focus/actions";
import { createFocusStore, type FocusSnap, type FocusStore } from "@/lib/focus/store";
import {
  FOCUS_RANGE,
  LONG_BREAK_EVERY,
  NUDGES,
  REST_RANGE,
  SPLITS,
  askedMinutes,
  breakMinutes,
  clockText,
  extraMs,
  leftMs,
  nextRound,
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
  type FocusEvent,
  type FocusItem,
  type FocusState,
} from "@/lib/focus/timer";
import { Icon } from "./icons";

// The focus timer (plan docs/plans/focus-timer.md, slices 66 and 67). It lives in the signed-in frame,
// so the clock stays on screen while the page beside it changes. A computer shows a tile in the
// side menu and a small panel beside it; a phone shows a button above the tabs and the panel as
// a sheet from the bottom. When focus time ends nothing starts by itself: a pop-up asks whether
// to take the break or power through. The rules are in src/lib/focus/timer.ts; this file only
// draws them.

// What the frame hands down. Nothing here changes as the clock runs: the provider sits above
// every page, and a value that changed each second would redraw the page with it (and, while a
// page is still arriving, make the browser throw away the part already sent). The parts that
// show the clock read it from the store themselves.
type Focus = {
  store: FocusStore;
  open: boolean;
  setOpen: (open: boolean) => void;
  // The account's open tasks, once the panel has asked for them.
  tasks: FocusItem[] | null;
};
const FocusContext = createContext<Focus | null>(null);
function useFocus(): Focus {
  const focus = useContext(FocusContext);
  if (!focus) throw new Error("The focus timer is only available inside the signed-in frame.");
  return focus;
}
function useSnap(): FocusSnap {
  const { store } = useFocus();
  return useSyncExternalStore(store.subscribe, store.getSnap, store.getServerSnap);
}

const TOAST_MS = 9000;
// The clock this file puts in front of the page's own title, so it can be taken off again.
const TITLE_CLOCK = /^(?:\+?\d{2,3}:\d\d|Break over) · /;

// The short ping. Browsers only let a page make sound after a click or a key press, so the
// sound is woken by one and stays ready for the round.
let audio: AudioContext | null = null;
function wakeSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    // No sound on this browser.
  }
}
function ping(notes: readonly number[]) {
  const out = audio;
  if (!out || out.state !== "running") return;
  try {
    notes.forEach((pitch, i) => {
      const tone = out.createOscillator();
      const level = out.createGain();
      const at = out.currentTime + i * 0.24;
      tone.frequency.value = pitch;
      level.gain.setValueAtTime(0.0001, at);
      level.gain.exponentialRampToValueAtTime(0.22, at + 0.02);
      level.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      tone.connect(level).connect(out.destination);
      tone.start(at);
      tone.stop(at + 0.23);
    });
  } catch {
    // No sound this time.
  }
}
const newId = () => crypto.randomUUID();

// The few words and the clock shown for where the timer is.
function face(state: FocusState, now: number): { label: string; clock: string } {
  if (state.phase === "focus") return { label: state.left === null ? "Focus" : "Paused", clock: clockText(leftMs(state, now)) };
  if (state.phase === "over") return { label: state.askedAt === null ? "Extra time" : "Time's up", clock: plusText(extraMs(state, now)) };
  if (state.phase === "break") return { label: "Break", clock: clockText(leftMs(state, now)) };
  if (state.phase === "breakdone") return { label: "Break over", clock: "" };
  return { label: "", clock: "" };
}

export function FocusProvider({ account, children }: { account: string; children: React.ReactNode }) {
  const [store] = useState(() => createFocusStore(account, (round) => logFocusAction(round, account)));
  const [open, setOpenState] = useState(false);
  const [tasks, setTasks] = useState<FocusItem[] | null>(null);

  const setOpen = useCallback((next: boolean) => {
    setOpenState(next);
    if (!next) return;
    // The task picker's list is fetched each time the panel opens.
    focusTasksAction()
      .then((result) => {
        if (result.ok) setTasks(result.tasks);
      })
      .catch(() => {
        // HQ couldn't be reached: the timer works without a task.
      });
  }, []);

  const value = useMemo(() => ({ store, open, setOpen, tasks }), [store, open, setOpen, tasks]);
  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

// The way in: a tile in the side menu on a computer, a button above the tabs on a phone.
export function FocusOpener({ place }: { place: "rail" | "phone" }) {
  const { open, setOpen } = useFocus();
  const { state, now } = useSnap();
  const { label, clock } = face(state, now);
  const idle = state.phase === "idle";
  const moving = state.phase === "focus" || state.phase === "break";
  return (
    <button
      type="button"
      className={place === "rail" ? "focus-chip" : "focus-pill"}
      data-phase={state.phase}
      data-asking={(state.phase === "over" && state.askedAt !== null) || undefined}
      aria-expanded={open}
      onClick={() => setOpen(!open)}
    >
      <Icon name="timer" />
      {idle ? (
        <span className="focus-o-label">
          Focus<span className={place === "rail" ? undefined : "sr-only"}> timer</span>
        </span>
      ) : (
        <>
          <span className="sr-only">Focus timer: </span>
          <span className="focus-o-label">{label}</span>
          {clock && <span className="focus-o-clock">{clock}</span>}
        </>
      )}
      {place === "rail" && !idle && <span className="focus-o-sub">{state.item?.title ?? `Round ${state.round}`}</span>}
      {place === "rail" && moving && <progress className="focus-bar" max={state.total} value={state.total - leftMs(state, now)} aria-hidden="true" />}
    </button>
  );
}

// The Focus button on an open task's row: opens the timer with that task chosen. While a round
// is running it only opens the timer, because a round keeps the task it was started on.
export function FocusStart({ id, title }: { id: string; title: string }) {
  const focus = useContext(FocusContext);
  if (!focus) return null;
  return (
    <button
      type="button"
      className="focus-go"
      aria-label={`Focus on: ${title}`}
      title="Focus on this"
      onClick={() => {
        focus.store.act((state) => setItem(state, { id, title }));
        focus.setOpen(true);
      }}
    >
      <Icon name="timer" />
    </button>
  );
}

// For a button elsewhere on the page that starts on a task (Today's Do next card): opens the
// timer with that task chosen. Null where there is no timer.
export function useFocusOn(): ((item: { id: string; title: string }) => void) | null {
  const focus = useContext(FocusContext);
  if (!focus) return null;
  return (item) => {
    focus.store.act((state) => setItem(state, item));
    focus.setOpen(true);
  };
}

function TaskPicker() {
  const { store, tasks } = useFocus();
  const chosen = useSnap().state.item;
  const listed = tasks ?? [];
  const options = chosen && !listed.some((task) => task.id === chosen.id) ? [chosen, ...listed] : listed;
  return (
    <label className="focus-field">
      <span>Task</span>
      <select
        value={chosen?.id ?? ""}
        onChange={(e) => {
          const picked = options.find((task) => task.id === e.target.value) ?? null;
          store.act((state) => setItem(state, picked));
        }}
      >
        <option value="">No task</option>
        {options.map((task) => (
          <option key={task.id} value={task.id}>
            {task.title}
          </option>
        ))}
      </select>
    </label>
  );
}

// The person's own split. What is typed stays as typed; the timer takes it pulled inside the limits.
function OwnSplit({ state, store }: { state: FocusState; store: FocusStore }) {
  const [focusText, setFocusText] = useState(String(state.focus));
  const [restText, setRestText] = useState(String(state.rest));
  const take = (focus: string, rest: string) => {
    const f = Number(focus);
    const r = Number(rest);
    store.act((s) => setSplit(s, focus.trim() === "" || !Number.isFinite(f) ? s.focus : f, rest.trim() === "" || !Number.isFinite(r) ? s.rest : r, true));
  };
  return (
    <div className="focus-own">
      <label className="focus-field">
        <span>Focus minutes</span>
        <input
          type="number"
          inputMode="numeric"
          min={FOCUS_RANGE.min}
          max={FOCUS_RANGE.max}
          value={focusText}
          onChange={(e) => {
            setFocusText(e.target.value);
            take(e.target.value, restText);
          }}
          onBlur={() => setFocusText(String(state.focus))}
        />
      </label>
      <label className="focus-field">
        <span>Break minutes</span>
        <input
          type="number"
          inputMode="numeric"
          min={REST_RANGE.min}
          max={REST_RANGE.max}
          value={restText}
          onChange={(e) => {
            setRestText(e.target.value);
            take(focusText, e.target.value);
          }}
          onBlur={() => setRestText(String(state.rest))}
        />
      </label>
      <p className="focus-hint">
        Focus {FOCUS_RANGE.min} to {FOCUS_RANGE.max} minutes, break {REST_RANGE.min} to {REST_RANGE.max}.
      </p>
    </div>
  );
}

function Setup() {
  const { store } = useFocus();
  const { state } = useSnap();
  return (
    <>
      {state.note && <p className="focus-note">{state.note}</p>}
      <fieldset className="focus-splits">
        <legend className="sr-only">How long to focus and rest</legend>
        {SPLITS.map((split) => (
          <label key={split.focus} className="focus-split">
            <input
              type="radio"
              name="focus-split"
              aria-label={`${split.focus} min focus, ${split.rest} min break`}
              checked={!state.custom && state.focus === split.focus && state.rest === split.rest}
              onChange={() => store.act((s) => setSplit(s, split.focus, split.rest, false))}
            />
            <span className="focus-split-nums" aria-hidden="true">
              {split.focus} / {split.rest}
            </span>
            <span className="focus-split-words" aria-hidden="true">
              {split.words}
            </span>
          </label>
        ))}
        <label className="focus-split">
          <input type="radio" name="focus-split" aria-label="My own" checked={state.custom} onChange={() => store.act((s) => setSplit(s, s.focus, s.rest, true))} />
          <span className="focus-split-nums" aria-hidden="true">
            My own
          </span>
          <span className="focus-split-words" aria-hidden="true">
            Pick the minutes.
          </span>
        </label>
      </fieldset>
      {state.custom && <OwnSplit state={state} store={store} />}
      <TaskPicker />
      <label className="focus-check">
        <input type="checkbox" checked={state.sound} onChange={(e) => store.act((s) => setSound(s, e.target.checked))} />
        <span>Sound</span>
      </label>
      <p className="focus-hint">
        When focus time ends, HQ asks whether to take the break or power through. Every {LONG_BREAK_EVERY}th break is three times as long.
      </p>
      <div className="focus-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            wakeSound();
            store.act((s, now) => start(s, now, newId()));
          }}
        >
          Start focus
        </button>
      </div>
    </>
  );
}

function Running() {
  const { store } = useFocus();
  const { state, now } = useSnap();
  const { label, clock } = face(state, now);
  const stopNow = (
    <button type="button" className="btn" onClick={() => store.act((s, at) => stop(s, at))}>
      Stop
    </button>
  );
  const long = state.phase === "break" && state.round % LONG_BREAK_EVERY === 0;
  return (
    <>
      <p className="focus-where">
        <span>{label}</span>
        <span>
          Round {state.round}
          {long ? " · long break" : ""}
        </span>
      </p>
      {state.phase === "breakdone" ? (
        <p className="focus-ready">Round {state.round} is ready when you are.</p>
      ) : (
        <div className="focus-clock" role="timer" aria-live="off">
          {clock}
        </div>
      )}
      {(state.phase === "focus" || state.phase === "break") && <progress className="focus-bar" max={state.total} value={state.total - leftMs(state, now)} aria-hidden="true" />}
      {state.phase === "over" && <p className="focus-hint">Past the planned {state.focus} minutes. It all counts as focus time.</p>}
      {state.phase === "break" && <p className="focus-nudge">{NUDGES[(state.round - 1) % NUDGES.length]}</p>}
      {state.phase === "breakdone" ? <TaskPicker /> : state.item && <p className="focus-task">{state.item.title}</p>}
      <div className="focus-actions">
        {state.phase === "focus" &&
          (state.left === null ? (
            <button type="button" className="btn btn-primary" onClick={() => store.act((s, at) => pause(s, at))}>
              Pause
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => store.act((s, at) => resume(s, at))}>
              Resume
            </button>
          ))}
        {state.phase === "over" && (
          <button type="button" className="btn btn-primary" onClick={() => store.act((s, at) => takeBreak(s, at))}>
            Take the break
          </button>
        )}
        {state.phase === "break" && (
          <button type="button" className="btn btn-primary" onClick={() => store.act((s) => skipBreak(s))}>
            Skip the break
          </button>
        )}
        {state.phase === "breakdone" && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              wakeSound();
              store.act((s, at) => nextRound(s, at, newId()));
            }}
          >
            Start round {state.round}
          </button>
        )}
        {stopNow}
      </div>
    </>
  );
}

function FocusPanel() {
  const { open, setOpen } = useFocus();
  const snap = useSnap();
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);
  if (!open) return null;
  return (
    <section
      ref={box}
      className="focus-panel"
      aria-label="Focus timer"
      data-phase={snap.state.phase}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <header className="focus-head">
        <h2>Focus timer</h2>
        <button type="button" className="focus-x" aria-label="Close" onClick={() => setOpen(false)}>
          <Icon name="close" />
        </button>
      </header>
      {snap.state.phase === "idle" ? <Setup /> : <Running />}
    </section>
  );
}

// The question at the end of focus time. It is a real pop-up: the page behind waits, and
// Escape does not answer for the person. Left alone for 10 minutes, the timer stops itself.
function FocusAsk() {
  const { store } = useFocus();
  const { state } = useSnap();
  const box = useRef<HTMLDialogElement>(null);
  const asking = state.phase === "over" && state.askedAt !== null;
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (asking && !dialog.open) dialog.showModal();
    else if (!asking && dialog.open) dialog.close();
  }, [asking]);
  const minutes = askedMinutes(state);
  const again = minutes > state.focus;
  return (
    <dialog
      ref={box}
      className="focus-ask"
      aria-labelledby="focus-ask-title"
      onCancel={(e) => e.preventDefault()}
      onClose={() => {
        // A browser may close it on a second Escape. The question is still open, so it comes back.
        const now = store.getSnap().state;
        if (now.phase === "over" && now.askedAt !== null) box.current?.showModal();
      }}
    >
      <h2 id="focus-ask-title">{minutes} minutes done</h2>
      <p className="focus-ask-q">
        Take your {breakMinutes(state)}-minute break, or {again ? "keep going" : "power through"}?
      </p>
      {state.item && <p className="focus-task">{state.item.title}</p>}
      <div className="focus-actions">
        <button type="button" className="btn btn-primary" onClick={() => store.act((s, at) => takeBreak(s, at))}>
          Take the break
        </button>
        <button type="button" className="btn" onClick={() => store.act((s, at) => powerThrough(s, at))}>
          {again ? "Keep going" : "Power through"}
        </button>
        <button type="button" className="btn focus-quiet" onClick={() => store.act((s, at) => stop(s, at))}>
          Stop for now
        </button>
      </div>
      <p className="focus-hint">
        {again ? "Keep going" : "Power through"} keeps counting as focus time and asks again in 10 minutes. No answer for 10 minutes stops the timer.
      </p>
    </dialog>
  );
}

// Everything the timer draws outside the side menu: the phone's button, the panel, the pop-up
// and the line of words that says what just happened.
export function FocusLayer() {
  const { store } = useFocus();
  const snap = useSnap();
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((words: string) => {
    setToast(words);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), TOAST_MS);
  }, []);

  // What just happened, in the tab where it happened: a ping and a line of words.
  useEffect(
    () =>
      store.listen((events: FocusEvent[]) => {
        const state = store.getSnap().state;
        for (const event of events) {
          if (event.type === "ask" || event.type === "ask-again") {
            if (state.sound) ping([880, 660]);
          } else if (event.type === "no-answer") {
            if (state.sound) ping([440]);
            say(state.note);
          } else if (event.type === "break") {
            say(`Break started: ${event.minutes} minutes. ${event.nudge}`);
          } else if (event.type === "break-over") {
            if (state.sound) ping([660, 880]);
            say(`Break over. Round ${state.round} is ready when you are.`);
          } else if (event.type === "unsaved") {
            say(event.clock ? "A focus round was not saved: this device's clock is ahead of the real time." : "A focus round could not be saved.");
          }
        }
      }),
    [store, say],
  );
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  // After a reload the sound has to be woken again by the next click or key press.
  const wanted = snap.state.sound && snap.state.phase !== "idle";
  useEffect(() => {
    if (!wanted) return;
    document.addEventListener("pointerdown", wakeSound);
    document.addEventListener("keydown", wakeSound);
    return () => {
      document.removeEventListener("pointerdown", wakeSound);
      document.removeEventListener("keydown", wakeSound);
    };
  }, [wanted]);

  // The clock goes in front of the tab's title, so it shows while another tab is being read.
  const { label, clock } = face(snap.state, snap.now);
  const lead = clock || label;
  useEffect(() => {
    const plain = document.title.replace(TITLE_CLOCK, "");
    const want = lead ? `${lead} · ${plain}` : plain;
    if (document.title !== want) document.title = want;
  });

  return (
    <>
      <FocusOpener place="phone" />
      <FocusPanel />
      <FocusAsk />
      <p className="focus-toast" role="status">
        {toast}
      </p>
    </>
  );
}
