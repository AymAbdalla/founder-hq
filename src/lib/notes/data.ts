import "server-only";
import { logEvent } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { NoteFields, NoteKind } from "./input";

// Thin database calls for the scratch pad (spec P74). They run as the signed-in user, so
// row-level security decides what is visible. Database text is never passed on.
export type Note = {
  id: string;
  title: string | null;
  body: string;
  project_id: string | null;
  kind: NoteKind | null;
  pinned: boolean;
  created_at: string;
  // When the title or the words were last edited.
  updated_at: string;
  // The item this note was made into, when it still exists.
  item: { id: string; title: string; done: boolean } | null;
};
export type NoteResult<T> = { ok: true; value: T } | { ok: false; message: string };

// The scratch pad shows the most recently edited notes; older ones stay stored.
export const NOTES_SHOWN = 300;
const COLUMNS = "id, title, body, project_id, kind, pinned, created_at, updated_at, item:items(id,title,done_at)";
const FAILED = "Couldn't save the note. Try again.";
const MISSING = "That note doesn't exist any more.";

type Row = Omit<Note, "item"> & { item: { id: string; title: string; done_at: string | null } | null };
const shape = ({ item, ...row }: Row): Note => ({ ...row, item: item ? { id: item.id, title: item.title, done: item.done_at !== null } : null });

function failure(action: string, error: { code?: string }, message = FAILED): { ok: false; message: string } {
  logEvent("notes_failed", { action, code: error.code ?? "unknown" });
  return { ok: false, message };
}

export async function listNotes(): Promise<NoteResult<Note[]>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("notes").select(COLUMNS).order("updated_at", { ascending: false }).order("id").limit(NOTES_SHOWN);
  if (error) return failure("list", error, "Couldn't load your notes. Try again in a moment.");
  return { ok: true, value: (data as unknown as Row[]).map(shape) };
}

export async function getNote(id: string): Promise<NoteResult<Note | null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("notes").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) return failure("get", error);
  return { ok: true, value: data ? shape(data as unknown as Row) : null };
}

// Saves a note's title, words and tags: a new note when there is no id, else that note.
export async function saveNote(id: string | null, fields: NoteFields): Promise<NoteResult<Note>> {
  const db = await createSupabaseServerClient();
  const { data, error } = id ? await db.from("notes").update(fields).eq("id", id).select(COLUMNS).maybeSingle() : await db.from("notes").insert(fields).select(COLUMNS).single();
  // P0001 is the demo account's row limit.
  if (error) return failure(id ? "update" : "create", error, error.code === "P0001" ? "The demo holds 200 notes. Delete one to add another." : FAILED);
  return data ? { ok: true, value: shape(data as unknown as Row) } : { ok: false, message: MISSING };
}

export async function pinNote(id: string, pinned: boolean): Promise<NoteResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("notes").update({ pinned }).eq("id", id).select("id").maybeSingle();
  if (error) return failure("pin", error, "Couldn't change the pin. Try again.");
  return data ? { ok: true, value: null } : { ok: false, message: MISSING };
}

export async function markNoteMade(id: string, itemId: string): Promise<NoteResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("notes").update({ item_id: itemId }).eq("id", id).select("id").maybeSingle();
  if (error) return failure("mark", error);
  return data ? { ok: true, value: null } : { ok: false, message: MISSING };
}

export async function deleteNote(id: string): Promise<NoteResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("notes").delete().eq("id", id).select("id").maybeSingle();
  if (error) return failure("delete", error, "Couldn't delete the note. Try again.");
  return data ? { ok: true, value: null } : { ok: false, message: MISSING };
}
