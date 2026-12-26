"use server";

import { refresh } from "next/cache";
import { logRound, type LogResult } from "@/lib/focus/data";
import { accountId } from "@/lib/account-id";
import { earlyRound, parseRound } from "@/lib/focus/input";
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
// `account` is the account the browser keeps the round for. A round is saved only while that
// same account is signed in: if nobody is (the sign-in ran out, or was ended in another tab), or
// someone else is, the round waits in the browser. It is never saved to a different account.
export async function logFocusAction(input: unknown, account: unknown): Promise<LogResult> {
  const me = await accountId();
  if (!me || me !== account) return { ok: false, again: true };
  const now = Date.now();
  const round = parseRound(input, now);
  if (!round) {
    // A browser clock that runs ahead: the round is good once the real time catches up.
    const early = earlyRound(input, now);
    if (early === "wait") return { ok: false, again: true };
    return early === "far" ? { ok: false, again: false, why: "clock" } : { ok: false, again: false };
  }
  const logged = await logRound(round);
  // Today's focus tile belongs on whatever page is open.
  if (logged.ok) refresh();
  return logged;
}
