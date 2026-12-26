"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { MAX_DATE, MIN_DATE } from "@/lib/calendar";
import { isDateString, isTimeZone, todayIn } from "@/lib/dates";
import { undoActivity } from "@/lib/agents/connections";
import { addWait, createItem, deleteItem, getItem, moveItem, removeWait, setItemDone, setItemDueDate, setItemPriority, setItemState, updateItem } from "@/lib/items/data";
import { isItemId, isItemState, isPriority, parseItemInput } from "@/lib/items/input";
import { createProject } from "@/lib/projects/data";
import { isProjectId, parseProjectInput } from "@/lib/projects/input";
import { currentTimeZone } from "@/lib/time-zone";

// Every action that saves calls refresh(), so tabs remembered in the browser never show old data.

// The add box and the edit form get a result back instead of a redirect, so they can keep
// what was typed when something goes wrong (spec P48).
export type ItemSaveResult = { ok: true; title: string; where: string | null } | { ok: false; problems: string[] };
export type RowResult = { ok: true } | { ok: false; message: string };

// The value the add box's project picker sends for "New project…".
const NEW_PROJECT = "new";

function text(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === "string" ? value : undefined;
}

// "Today" for the person typing: the zone their browser sent with the form, else the cookie.
async function todayFor(form: FormData): Promise<string> {
  const zone = text(form, "tz");
  return todayIn(isTimeZone(zone) ? zone : await currentTimeZone());
}

// The edit form sends the state it was opened with beside the one chosen. The state is only
// changed when the person chose a different one, so saving a note never undoes a tick made
// elsewhere in the meantime.
function itemFields(form: FormData, project: string | undefined) {
  const chosen = text(form, "state");
  const state = chosen !== undefined && chosen !== text(form, "stateWas") ? chosen : undefined;
  return { state, title: text(form, "title"), kind: text(form, "kind"), priority: text(form, "priority"), notes: text(form, "notes"), project, date: text(form, "date"), time: text(form, "time") };
}

export async function createItemAction(form: FormData): Promise<ItemSaveResult> {
  const today = await todayFor(form);
  const choice = text(form, "project");
  const wantsNewProject = choice === NEW_PROJECT;

  // Check the item first, so a refused item never leaves a new empty project behind.
  const parsed = parseItemInput(itemFields(form, wantsNewProject ? "" : choice), today);
  const newProject = wantsNewProject ? parseProjectInput({ name: text(form, "newProject") }) : null;
  const problems = [...(parsed.ok ? [] : parsed.problems), ...(newProject && !newProject.ok ? newProject.problems : [])];
  if (!parsed.ok || (newProject && !newProject.ok)) return { ok: false, problems };

  let projectId = parsed.value.project_id;
  if (newProject?.ok) {
    const created = await createProject(newProject.value);
    if (!created.ok) return { ok: false, problems: [created.message] };
    projectId = created.value.id;
  }
  const saved = await createItem({ ...parsed.value, project_id: projectId });
  if (!saved.ok) return { ok: false, problems: [saved.message] };
  refresh();
  return { ok: true, title: saved.value.title, where: saved.value.project?.name ?? null };
}

export async function updateItemAction(id: string, form: FormData): Promise<ItemSaveResult> {
  if (!isItemId(id)) return { ok: false, problems: ["That item doesn't exist."] };
  const parsed = parseItemInput(itemFields(form, text(form, "project")), await todayFor(form));
  if (!parsed.ok) return { ok: false, problems: parsed.problems };
  const saved = await updateItem(id, parsed.value);
  if (!saved.ok) return { ok: false, problems: [saved.message] };
  refresh();
  return { ok: true, title: saved.value.title, where: saved.value.project?.name ?? null };
}

// The checkbox on every item row.
export async function setDoneAction(id: string, done: boolean): Promise<RowResult> {
  if (!isItemId(id) || typeof done !== "boolean") return { ok: false, message: "That item doesn't exist." };
  const saved = await setItemDone(id, done);
  if (!saved.ok) return { ok: false, message: saved.message };
  refresh();
  return { ok: true };
}

// The Move to buttons, the arrow keys and drag and drop on the board.
export async function moveItemStateAction(id: string, state: string): Promise<RowResult> {
  if (!isItemId(id) || !isItemState(state)) return { ok: false, message: "That item doesn't exist." };
  const saved = await setItemState(id, state);
  if (!saved.ok) return { ok: false, message: saved.message };
  refresh();
  return { ok: true };
}

// The same move for the board's buttons before the browser code has loaded: a plain form post,
// which redraws the board from the server.
export async function moveItemStateFormAction(id: string, state: string): Promise<void> {
  await moveItemStateAction(id, state);
}

// Moves an item to another day from the calendar (drag, the Move panel, the keyboard). Only the
// due date is saved; the time stays.
export async function moveItemDateAction(id: string, date: string): Promise<RowResult> {
  if (!isItemId(id)) return { ok: false, message: "That item doesn't exist." };
  if (!isDateString(date) || date < MIN_DATE || date > MAX_DATE) return { ok: false, message: "Choose a real date between 1970 and 2100." };
  const saved = await setItemDueDate(id, date);
  if (!saved.ok) return { ok: false, message: saved.message };
  refresh();
  return { ok: true };
}

// The same move for the Move panel before the browser code has loaded: a plain form post. Bound
// with a day it is a day button; bound with only the item it reads the date field.
export async function moveItemDateFormAction(id: string, date: string | FormData): Promise<void> {
  const day = typeof date === "string" ? date : date.get("date");
  await moveItemDateAction(id, typeof day === "string" ? day : "");
}

// The priority control on every open item row (spec P51). An empty choice clears it.
export async function setPriorityAction(id: string, priority: string): Promise<RowResult> {
  if (!isItemId(id)) return { ok: false, message: "That item doesn't exist." };
  if (priority !== "" && !isPriority(priority)) return { ok: false, message: "Choose high, medium, low or no priority." };
  const saved = await setItemPriority(id, priority === "" ? null : priority);
  if (!saved.ok) return { ok: false, message: saved.message };
  refresh();
  return { ok: true };
}

// The "Mark done" and "Reopen" buttons on an item's own page.
export async function setDoneFromPageAction(id: string, done: boolean): Promise<void> {
  if (!isItemId(id)) redirect("/");
  const saved = await setItemDone(id, done === true);
  if (saved.ok) refresh();
  redirect(saved.ok ? `/items/${id}` : `/items/${id}?error=done`);
}

export async function deleteItemAction(id: string): Promise<void> {
  if (!isItemId(id)) redirect("/");
  const found = await getItem(id);
  const back = found.ok && found.value?.project_id ? `/projects/${found.value.project_id}` : "/inbox";
  const deleted = await deleteItem(id);
  if (deleted.ok) refresh();
  redirect(deleted.ok ? back : `/items/${id}?error=delete`);
}

// Plan slice 40b: undo one change an AI tool made to this item. The database refuses when the
// field has been changed again since, so nothing newer is ever overwritten.
const UNDO_ERRORS: Record<string, string> = { changed_since: "undo-changed", already: "undo-already" };
export async function undoActivityAction(id: string, activityId: string): Promise<void> {
  if (!isItemId(id) || !isItemId(activityId)) redirect("/");
  const outcome = await undoActivity(activityId);
  if (outcome === "undone") refresh();
  redirect(outcome === "undone" ? `/items/${id}?done=undone` : `/items/${id}?error=${UNDO_ERRORS[outcome] ?? "undo"}`);
}

const WAIT_ERRORS: Record<string, string> = {
  "That would make these items wait on each other.": "wait-cycle",
  "An item can't wait on itself.": "wait-self",
};

export async function addWaitAction(id: string, form: FormData): Promise<void> {
  if (!isItemId(id)) redirect("/");
  const waitsOn = text(form, "waitsOn");
  if (!isItemId(waitsOn)) redirect(`/items/${id}?error=wait-pick`);
  const saved = await addWait(id, waitsOn);
  if (saved.ok) refresh();
  redirect(saved.ok ? `/items/${id}` : `/items/${id}?error=${WAIT_ERRORS[saved.message] ?? "wait"}`);
}

// The same link, added from the other side: `id` is the item being waited on (spec 3.3, "a
// link can be added from either item").
export async function addHoldAction(id: string, form: FormData): Promise<void> {
  if (!isItemId(id)) redirect("/");
  const waiter = text(form, "waiter");
  if (!isItemId(waiter)) redirect(`/items/${id}?error=hold-pick`);
  const saved = await addWait(waiter, id);
  if (saved.ok) refresh();
  redirect(saved.ok ? `/items/${id}` : `/items/${id}?error=${WAIT_ERRORS[saved.message] ?? "wait"}`);
}

// Removes a link from the page of the item being waited on, and stays on that page.
export async function removeHoldAction(id: string, waiter: string): Promise<void> {
  if (!isItemId(id) || !isItemId(waiter)) redirect("/");
  const saved = await removeWait(waiter, id);
  if (saved.ok) refresh();
  redirect(saved.ok ? `/items/${id}` : `/items/${id}?error=wait-remove`);
}

export async function removeWaitAction(id: string, waitsOn: string): Promise<void> {
  if (!isItemId(id) || !isItemId(waitsOn)) redirect("/");
  const saved = await removeWait(id, waitsOn);
  if (saved.ok) refresh();
  redirect(saved.ok ? `/items/${id}` : `/items/${id}?error=wait-remove`);
}

// Spec P15: the Inbox's quick "assign to a project" control on each row.
export async function assignItemAction(id: string, form: FormData): Promise<void> {
  const project = text(form, "project");
  if (!isItemId(id) || !isProjectId(project)) redirect("/inbox?error=assign-pick");
  const moved = await moveItem(id, project);
  if (!moved.ok) redirect("/inbox?error=assign");
  refresh();
}
