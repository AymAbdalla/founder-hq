"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createItem } from "@/lib/items/data";
import { parseItemInput } from "@/lib/items/input";
import { createNote, deleteNote, getNote, markNoteMade } from "@/lib/notes/data";
import { isNoteId, noteTask, parseNote } from "@/lib/notes/input";
import { isProjectId } from "@/lib/projects/input";
import { currentToday } from "@/lib/time-zone";

// The Note box (in the frame and on the scratch pad) gets a result back instead of a redirect,
// so it can keep what was typed when the note is refused.
export type NoteSaveResult = { ok: true } | { ok: false; message: string };

export async function saveNoteAction(form: FormData): Promise<NoteSaveResult> {
  const parsed = parseNote(form.get("note"));
  if (!parsed.ok) return parsed;
  const saved = await createNote(parsed.value);
  if (!saved.ok) return saved;
  refresh();
  return { ok: true };
}

// Make a note into a to-do in the chosen project, or the Inbox. The note stays, marked with
// the item it became.
export async function makeTaskAction(id: string, form: FormData): Promise<void> {
  if (!isNoteId(id)) redirect("/notes?error=missing");
  const found = await getNote(id);
  if (!found.ok || !found.value) redirect("/notes?error=missing");
  if (found.value.item) redirect("/notes?error=made");
  const project = form.get("project");
  if (typeof project === "string" && project !== "" && !isProjectId(project)) redirect("/notes?error=project");
  const made = noteTask(found.value.body);
  const input = parseItemInput({ title: made.title, notes: made.notes ?? "", project: typeof project === "string" ? project : "" }, await currentToday());
  if (!input.ok) redirect("/notes?error=task");
  const item = await createItem(input.value);
  if (!item.ok) redirect("/notes?error=task");
  const marked = await markNoteMade(id, item.value.id);
  refresh();
  redirect(marked.ok ? "/notes" : "/notes?error=mark");
}

export async function deleteNoteAction(id: string): Promise<void> {
  if (!isNoteId(id)) redirect("/notes?error=missing");
  const deleted = await deleteNote(id);
  if (deleted.ok) refresh();
  redirect(deleted.ok ? "/notes" : "/notes?error=delete");
}
