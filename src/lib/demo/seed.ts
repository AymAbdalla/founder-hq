import { addDays } from "@/lib/dates";
import type { ProjectColor } from "@/lib/projects/colors";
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
export type DemoSeed = { projects: DemoProject[]; items: DemoItem[]; waits: DemoWait[] };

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

export function buildDemoSeed(today: string): DemoSeed {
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
  };
}
