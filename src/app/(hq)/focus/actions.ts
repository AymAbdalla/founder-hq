"use server";

import { listItems } from "@/lib/items/data";
import { ITEM_TITLE_MAX, type FocusItem } from "@/lib/focus/timer";

// The focus timer is on every page, so its actions hand a result back instead of moving the page.

// How many open tasks the timer's task picker offers.
const TASKS_SHOWN = 200;

// The account's open tasks, for choosing what a round is for.
export async function focusTasksAction(): Promise<{ ok: true; tasks: FocusItem[] } | { ok: false }> {
  const open = await listItems({ open: true });
  if (!open.ok) return { ok: false };
  return { ok: true, tasks: open.value.slice(0, TASKS_SHOWN).map((item) => ({ id: item.id, title: item.title.slice(0, ITEM_TITLE_MAX) })) };
}
