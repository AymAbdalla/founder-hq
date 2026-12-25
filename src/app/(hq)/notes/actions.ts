"use server";

import { refresh } from "next/cache";
import { createItem } from "@/lib/items/data";
import { parseItemInput } from "@/lib/items/input";
import { deleteNote, getNote, listNotes, markNoteMade, pinNote, type Note } from "@/lib/notes/data";
import { isNoteId, noteTask } from "@/lib/notes/input";
import { savePadNote, type PadNoteInput, type PadSaveResult } from "@/lib/notes/save";
import { isProjectId } from "@/lib/projects/input";
import { currentToday } from "@/lib/time-zone";

// The scratch pad is on every page, so its actions hand a result back instead of moving the
// page: the pad keeps what was typed and says in words when something is refused.
export type NoteActionResult = { ok: true; note: Note } | { ok: false; message: string };
export type NoteDoneResult = { ok: true } | { ok: false; message: string };

const MISSING = "That note doesn't exist any more.";

// Saves what is typed in the pad. Called by itself a moment after typing stops.
export async function savePadNoteAction(input: PadNoteInput): Promise<PadSaveResult> {
  return savePadNote(input);
}

// The notes as they are now, for a tab that is looked at again after a while.
export async function listNotesAction(): Promise<{ ok: true; notes: Note[] } | { ok: false }> {
  const notes = await listNotes();
  return notes.ok ? { ok: true, notes: notes.value } : { ok: false };
}

// One note as it is now, for opening it: `note` is null when it no longer exists.
export async function getNoteAction(id: string): Promise<{ ok: true; note: Note | null } | { ok: false }> {
  if (!isNoteId(id)) return { ok: true, note: null };
  const found = await getNote(id);
  return found.ok ? { ok: true, note: found.value } : { ok: false };
}

export async function pinNoteAction(id: string, pinned: boolean): Promise<NoteDoneResult> {
  if (!isNoteId(id) || typeof pinned !== "boolean") return { ok: false, message: MISSING };
  const done = await pinNote(id, pinned);
  return done.ok ? { ok: true } : done;
}

export async function deleteNoteAction(id: string): Promise<NoteDoneResult> {
  if (!isNoteId(id)) return { ok: false, message: MISSING };
  const done = await deleteNote(id);
  return done.ok ? { ok: true } : done;
}

// Make a note into a to-do in the chosen project, or the Inbox. The note stays, marked with
// the item it became.
export async function makeTaskAction(id: string, project: string): Promise<NoteActionResult> {
  if (!isNoteId(id)) return { ok: false, message: MISSING };
  const found = await getNote(id);
  if (!found.ok) return found;
  if (!found.value) return { ok: false, message: MISSING };
  if (found.value.item) return { ok: false, message: "That note was already made into a task." };
  if (typeof project !== "string" || (project !== "" && !isProjectId(project))) return { ok: false, message: "Choose a project from the list." };
  const made = noteTask(found.value);
  const input = parseItemInput({ title: made.title, notes: made.notes ?? "", project }, await currentToday());
  if (!input.ok) return { ok: false, message: "Couldn't make the task. Try again." };
  const item = await createItem(input.value);
  if (!item.ok) return { ok: false, message: "Couldn't make the task. Try again." };
  const marked = await markNoteMade(id, item.value.id);
  // The new task belongs on whatever page is open.
  refresh();
  if (!marked.ok) return { ok: false, message: "The task was made, but the note couldn't be marked. The task is in its list." };
  const after = await getNote(id);
  return after.ok && after.value ? { ok: true, note: after.value } : { ok: false, message: MISSING };
}
