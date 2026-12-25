"use server";

import { refresh } from "next/cache";
import { logRound } from "@/lib/focus/data";
import { parseRound } from "@/lib/focus/input";
import { ITEM_TITLE_MAX, type FocusItem } from "@/lib/focus/timer";
import { listItems } from "@/lib/items/data";

// The focus timer is on every page, so its actions hand a result back instead of moving the page.

// How many open tasks the timer's task picker offers.
const TASKS_SHOWN = 200;

// The account's open tasks, for choosing what a round is for.
export async function focusTasksAction(): Promise<{ ok: true; tasks: FocusItem[] } | { ok: false }> {
  const open = await listItems({ open: true });
  if (!open.ok) return { ok: false };
  return { ok: true, tasks: open.value.slice(0, TASKS_SHOWN).map((item) => ({ id: item.id, title: item.title.slice(0, ITEM_TITLE_MAX) })) };
}

// Saves one finished round to the focus log. `again` says whether the browser should keep the
// round and send it later. A round that is not a round is dropped: sending it again cannot help.
export async function logFocusAction(input: unknown): Promise<{ ok: true } | { ok: false; again: boolean }> {
  const round = parseRound(input, Date.now());
  if (!round) return { ok: false, again: false };
  const logged = await logRound(round);
  // Today's focus tile belongs on whatever page is open.
  if (logged.ok) refresh();
  return logged;
}
