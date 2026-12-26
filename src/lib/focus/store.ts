import { initialFocus, parseStored, stop, tick, type FocusEvent, type FocusRound, type FocusState, type FocusStep } from "./timer";

// Where the focus timer lives in the browser. The timer is kept in the browser's own storage,
// which every tab of the site shares, so a reload or a second tab shows the same round. Each
// tab looks at the clock a few times a second and moves the timer on when something is due.
// The stored timer carries the account it belongs to: another account signing in on the same
// browser starts with a fresh one and never sees the last one's task.
// A finished round waits in the same storage until the server has it, so a lost connection or
// a closed tab does not lose it; the round's own id means sending it twice stores it once.
// Waiting rounds are kept per account and hold no words, only ids, times and minutes. They
// stay through a sign-out, and through another account using the same browser, until their own
// account is signed in again: the server takes a round only from the account it is kept for.
// The timer itself, with its task's title, is cleared at sign-out.

export type FocusSnap = { state: FocusState; now: number };
export type FocusStore = {
  subscribe: (watcher: () => void) => () => void;
  getSnap: () => FocusSnap;
  getServerSnap: () => FocusSnap;
  // Changes the timer: `change` is given the timer as it is now and the moment.
  act: (change: (state: FocusState, now: number) => FocusStep | FocusState) => void;
  // Hears what happened (the pop-up is due, a break began), in the tab where it happened.
  listen: (hearer: (events: FocusEvent[]) => void) => () => void;
};

// Sends one finished round to the server. `again` on a refusal says whether to keep it for later;
// `why` is "clock" when the round was refused for good because this device's clock is ahead.
export type SendRound = (round: FocusRound) => Promise<{ ok: true } | { ok: false; again: boolean; why?: "clock" }>;

const KEY = "hq-focus";
const WAITING_KEY = "hq-focus-rounds";
const WAITING_MAX = 50;
// The server takes no round older than this, so a waiting one that old can go.
const WAITING_KEPT_MS = 7 * 24 * 60 * 60_000;
const TRY_AGAIN_MS = 30_000;
const LOOK_EVERY_MS = 250;
const SERVER: FocusSnap = { state: initialFocus(), now: 0 };
const getServerSnap = () => SERVER;

function stored(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

const waitingKey = (account: string) => `${WAITING_KEY}:${account}`;
// Rounds of `account` that have ended and are not on the server yet.
function waitingOf(account: string): FocusRound[] {
  try {
    const kept = JSON.parse(window.localStorage.getItem(waitingKey(account)) ?? "null") as { rounds?: unknown } | null;
    if (kept && Array.isArray(kept.rounds)) return kept.rounds.filter((r) => r && typeof r === "object" && typeof r.id === "string");
  } catch {
    // Nothing readable is waiting.
  }
  return [];
}
function keepFor(account: string, rounds: FocusRound[]) {
  try {
    if (rounds.length === 0) window.localStorage.removeItem(waitingKey(account));
    else window.localStorage.setItem(waitingKey(account), JSON.stringify({ rounds: rounds.slice(-WAITING_MAX) }));
  } catch {
    // Storage is full or switched off.
  }
}
const addWaiting = (account: string, rounds: FocusRound[]) => keepFor(account, [...waitingOf(account).filter((kept) => !rounds.some((round) => round.id === kept.id)), ...rounds]);
// Waiting rounds too old for the server to take are dropped, whichever account they are kept
// for, so an account that never comes back to this browser leaves nothing behind for long.
function dropOldWaiting(now: number) {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(`${WAITING_KEY}:`)) keys.push(key);
    }
    for (const key of keys) {
      const account = key.slice(WAITING_KEY.length + 1);
      const rounds = waitingOf(account);
      const fresh = rounds.filter((round) => typeof round.endedAt === "number" && round.endedAt >= now - WAITING_KEPT_MS);
      if (fresh.length !== rounds.length) keepFor(account, fresh);
    }
    // The list from before rounds were kept per account.
    window.localStorage.removeItem(WAITING_KEY);
  } catch {
    // Storage is switched off.
  }
}

// At sign-out: the stored timer is cleared, with its task's title. A round that was running is
// stopped first, so the minutes worked join the waiting rounds and are saved when this account
// next signs in on this browser.
export function leaveFocus(now: number = Date.now()) {
  try {
    const text = window.localStorage.getItem(KEY);
    if (!text) return;
    const kept = JSON.parse(text) as { account?: unknown; state?: unknown } | null;
    if (kept && typeof kept.account === "string" && kept.account) {
      const caughtUp = tick(parseStored(JSON.stringify(kept.state)), now);
      const stopped = stop(caughtUp.state, now);
      const rounds = [...caughtUp.events, ...stopped.events].flatMap((event) => (event.type === "round" ? [event.round] : []));
      if (rounds.length > 0) addWaiting(kept.account, rounds);
    }
  } catch {
    // Not a stored timer.
  }
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Storage is switched off.
  }
}

export function createFocusStore(account: string, send: SendRound): FocusStore {
  // The stored text the current state was read from: undefined until the first look.
  let text: string | null | undefined;
  let snap = SERVER;
  let looking: ReturnType<typeof setInterval> | null = null;
  const watchers = new Set<() => void>();
  const hearers = new Set<(events: FocusEvent[]) => void>();

  function read(): FocusState {
    const now = stored();
    if (now === text) return snap.state;
    text = now;
    if (!now) return initialFocus();
    try {
      const kept = JSON.parse(now) as { account?: unknown; state?: unknown } | null;
      if (kept && kept.account === account) return parseStored(JSON.stringify(kept.state));
    } catch {
      // Not a stored timer.
    }
    // Someone else's timer, or nothing readable: it is cleared, and this account starts fresh.
    // Their round's minutes join their own waiting rounds, which hold no words and are kept
    // apart, for that account only.
    leaveFocus();
    text = null;
    return initialFocus();
  }
  function write(state: FocusState) {
    text = JSON.stringify({ account, state });
    try {
      window.localStorage.setItem(KEY, text);
    } catch {
      // Storage is full or switched off: the timer still works in this tab until it is reloaded.
    }
  }
  function show(state: FocusState, now: number) {
    const moving = state.phase === "focus" || state.phase === "over" || state.phase === "break";
    if (state === snap.state && (!moving || Math.floor(now / 1000) === Math.floor(snap.now / 1000))) return;
    snap = { state, now };
    watchers.forEach((watcher) => watcher());
  }
  const waiting = () => waitingOf(account);
  const keep = (rounds: FocusRound[]) => keepFor(account, rounds);
  let sending = false;
  let triedAt = 0;
  async function sendWaiting() {
    if (sending) return;
    sending = true;
    triedAt = Date.now();
    try {
      for (const round of waiting()) {
        const result = await send(round);
        if (!result.ok && result.again) continue;
        keep(waiting().filter((other) => other.id !== round.id));
        // Refused for good: said on screen, never dropped without a word.
        if (!result.ok) hearers.forEach((hearer) => hearer([{ type: "unsaved", clock: result.why === "clock" }]));
      }
    } catch {
      // HQ couldn't be reached: the rounds stay, and are sent again later.
    } finally {
      sending = false;
    }
  }
  const tell = (events: FocusEvent[]) => {
    if (events.length === 0) return;
    const rounds = events.flatMap((event) => (event.type === "round" ? [event.round] : []));
    if (rounds.length > 0) {
      addWaiting(account, rounds);
      void sendWaiting();
    }
    hearers.forEach((hearer) => hearer(events));
  };
  // Moves the timer on to this moment.
  function look() {
    const now = Date.now();
    const before = read();
    const step = tick(before, now);
    if (step.state !== before) write(step.state);
    show(step.state, now);
    tell(step.events);
    if (now - triedAt >= TRY_AGAIN_MS && waiting().length > 0) void sendWaiting();
  }
  const online = () => void sendWaiting();

  return {
    subscribe(watcher) {
      watchers.add(watcher);
      if (watchers.size === 1) {
        looking = setInterval(look, LOOK_EVERY_MS);
        window.addEventListener("storage", look);
        document.addEventListener("visibilitychange", look);
        window.addEventListener("online", online);
        dropOldWaiting(Date.now());
        look();
      }
      return () => {
        watchers.delete(watcher);
        if (watchers.size > 0 || looking === null) return;
        clearInterval(looking);
        looking = null;
        window.removeEventListener("storage", look);
        document.removeEventListener("visibilitychange", look);
        window.removeEventListener("online", online);
      };
    },
    getSnap: () => snap,
    getServerSnap,
    act(change) {
      look();
      const now = Date.now();
      const before = read();
      const result = change(before, now);
      const step: FocusStep = "events" in result ? result : { state: result, events: [] };
      if (step.state !== before) write(step.state);
      show(step.state, now);
      tell(step.events);
    },
    listen(hearer) {
      hearers.add(hearer);
      return () => {
        hearers.delete(hearer);
      };
    },
  };
}
