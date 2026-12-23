import { addDays } from "@/lib/dates";
import type { ProjectColor } from "@/lib/projects/colors";
import type { Area } from "@/lib/daily/input";
import type { ItemKind, ItemState, Priority } from "@/lib/items/input";

// Plan slice 31: the invented sample a demo visitor starts with. Three small projects of
// different kinds, so the demo shows that HQ is not only for software. Every name is made up.
// Pure: give it today's date (in the visitor's time zone) and it returns the rows, with due
// dates counted from that day, so the calendar and the Today groups always look alive.
export type DemoProject = { key: string; name: string; kind: string; summary: string; color: ProjectColor };
export type DemoItem = {
  key: string;
  project: string | null; // a project key, or null for the Inbox
  kind: ItemKind;
  title: string;
  notes: string | null;
  priority: Priority | null;
  state: ItemState;
  due_date: string | null;
  due_time: string | null;
  done_at: string | null; // only done items; the database sets their state from it
};
export type DemoWait = { item: string; on: string }; // `item` waits on `on`
export type DemoMustDo = { key: string; title: string; area: Area | null; link: string | null; position: number };
export type DemoTick = { must_do: string; day: string }; // a must-do key and the day it was ticked
export type DemoChallenge = {
  name: string;
  length_days: number;
  start_date: string;
  tracked_from: string;
  time_zone: string;
  mustDos: DemoMustDo[];
  ticks: DemoTick[];
};
export type DemoRule = { area: Area; body: string; position: number };
export type DemoSeed = { projects: DemoProject[]; items: DemoItem[]; waits: DemoWait[]; challenge: DemoChallenge; rules: DemoRule[] };

type Spec = {
  key: string;
  project: string | null;
  kind?: ItemKind;
  title: string;
  notes?: string;
  priority?: Priority;
  state?: "todo" | "doing";
  due?: number; // days from today (negative: overdue)
  time?: string;
  doneAgo?: number; // finished this many days ago
};

const PROJECTS: DemoProject[] = [
  { key: "app", name: "Pocket Pantry", kind: "App", color: "blue", summary: "A small app that tracks what is in the kitchen cupboards." },
  { key: "bakery", name: "Crumb & Co. pre-orders", kind: "Bakery", color: "orange", summary: "Weekend pre-orders for a neighbourhood bakery." },
  { key: "letter", name: "The Thursday Letter", kind: "Newsletter", color: "teal", summary: "A weekly newsletter about hiking small-town trails." },
];

const SPECS: Spec[] = [
  // Pocket Pantry
  { key: "scan", project: "app", kind: "feature", title: "Add barcode scanning to the pantry list", priority: "high", state: "doing", due: 3, notes: "Start with the camera permission screen." },
  { key: "expiry", project: "app", kind: "feature", title: "Show expiry dates in red when they are close", priority: "medium", due: 9 },
  { key: "dupes", project: "app", title: "Fix duplicate items after syncing two phones", priority: "high", state: "doing", due: -2 },
  { key: "recipes", project: "app", kind: "idea", title: "Suggest recipes from what is about to expire" },
  { key: "beta", project: "app", kind: "reminder", title: "Send the beta build to the testers", due: 0, time: "17:30" },
  { key: "crash", project: "app", title: "Set up crash reports", doneAgo: 5 },
  { key: "share", project: "app", kind: "feature", title: "Share a shopping list with a link", doneAgo: 12 },
  // Crumb & Co.
  { key: "flour", project: "bakery", title: "Confirm the flour order for the weekend", priority: "high", state: "doing", due: 1 },
  { key: "boxes", project: "bakery", kind: "reminder", title: "Pick up the new cake boxes", due: 2, time: "07:00" },
  { key: "cards", project: "bakery", title: "Print the pre-order cards", priority: "medium", due: -1 },
  { key: "subscribe", project: "bakery", kind: "idea", title: "Offer a monthly sourdough subscription" },
  { key: "window", project: "bakery", title: "Pick a pickup time window", priority: "high", due: 8 },
  { key: "form", project: "bakery", kind: "feature", title: "Online form for choosing a pickup slot", priority: "medium", due: 13, notes: "Needs the pickup window first." },
  { key: "buns", project: "bakery", title: "Test the cinnamon bun recipe", doneAgo: 3 },
  { key: "sticker", project: "bakery", title: "Order the shop window sticker", doneAgo: 9 },
  // The Thursday Letter
  { key: "draft", project: "letter", title: "Draft issue 12: winter trails", priority: "high", state: "doing", due: 2 },
  { key: "send", project: "letter", kind: "reminder", title: "Send issue 12 to subscribers", due: 4, time: "08:00" },
  { key: "photos", project: "letter", kind: "idea", title: "Ask readers to send in trail photos", priority: "low" },
  { key: "share-link", project: "letter", kind: "feature", title: "Add a share link to the end of each issue", priority: "medium", due: 18 },
  { key: "issue11", project: "letter", title: "Publish issue 11", doneAgo: 7 },
  { key: "volunteer", project: "letter", title: "Interview the trail volunteer", doneAgo: 14 },
  { key: "welcome", project: "letter", title: "Write the welcome email", doneAgo: 24 },
  // Inbox: not in a project yet
  { key: "proof", project: null, title: "Ask a friend to proofread the sign-up page" },
  { key: "calendar", project: null, kind: "idea", title: "Try one shared calendar for all three projects" },
  { key: "accountant", project: null, kind: "reminder", title: "Call the accountant about the spring deadline", due: 5, time: "10:00" },
];

// A done item's finish time: midday UTC that many days ago, so it lands on that calendar day
// for nearly every time zone, and never later than today.
function finishedAt(today: string, daysAgo: number): string {
  return `${addDays(today, -daysAgo)}T12:00:00Z`;
}

// Daily: one made-up challenge, partway through, with one earlier attempt that reset. It began
// 13 days ago; the first six days were complete, the seventh day missed one must-do (so day 1
// started again the day after), and the six days since are complete. Today is day 7 and two of
// four must-dos are ticked.
const CHALLENGE_MUST_DOS: DemoMustDo[] = [
  { key: "walk", title: "Walk for 20 minutes", area: "fitness", link: "https://example.com/walks", position: 0 },
  { key: "read", title: "Read 10 pages", area: "character", link: null, position: 1 },
  { key: "plan", title: "Plan tomorrow before closing the laptop", area: "work", link: null, position: 2 },
  { key: "phone", title: "No phone at breakfast", area: "lifestyle", link: null, position: 3 },
];

const RULES: DemoRule[] = [
  { area: "work", body: "Ship something small every week", position: 0 },
  { area: "work", body: "Answer messages in two batches a day", position: 1 },
  { area: "fitness", body: "Move every day, even if it is only a walk", position: 2 },
  { area: "character", body: "Keep a promise to yourself like one made to a friend", position: 3 },
  { area: "character", body: "Say thank you first", position: 4 },
  { area: "lifestyle", body: "Screens off an hour before bed", position: 5 },
];

function buildChallenge(today: string, timeZone: string): DemoChallenge {
  const start = addDays(today, -13);
  const ticks: DemoTick[] = [];
  for (let offset = -13; offset <= 0; offset++) {
    const day = addDays(today, offset);
    const keys = CHALLENGE_MUST_DOS.map((m) => m.key);
    // Day -7 missed the phone-free breakfast; today only the first two are ticked so far.
    const ticked = offset === -7 ? keys.slice(0, 3) : offset === 0 ? keys.slice(0, 2) : keys;
    for (const key of ticked) ticks.push({ must_do: key, day });
  }
  return { name: "30-day reset", length_days: 30, start_date: start, tracked_from: start, time_zone: timeZone, mustDos: CHALLENGE_MUST_DOS, ticks };
}

export function buildDemoSeed(today: string, timeZone = "UTC"): DemoSeed {
  const items = SPECS.map((s): DemoItem => ({
    key: s.key,
    project: s.project,
    kind: s.kind ?? "todo",
    title: s.title,
    notes: s.notes ?? null,
    priority: s.priority ?? null,
    state: s.doneAgo !== undefined ? "done" : (s.state ?? "todo"),
    due_date: s.due !== undefined ? addDays(today, s.due) : null,
    due_time: s.time ?? null,
    done_at: s.doneAgo !== undefined ? finishedAt(today, s.doneAgo) : null,
  }));
  return {
    projects: PROJECTS,
    items,
    waits: [
      { item: "form", on: "window" },
      { item: "expiry", on: "scan" },
    ],
    challenge: buildChallenge(today, timeZone),
    rules: RULES,
  };
}
