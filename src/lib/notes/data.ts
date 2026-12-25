import "server-only";
import { logEvent } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { copyTitle, noteStamp, type NoteFields, type NoteKind } from "./input";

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

// What the page knew when it sent a save. `base` is the note's last-edited time as the page
// last saw it. `newId` is the id the page chose for a note that has never been saved, so the
// same new note sent twice is stored once. `own` is the fingerprint of an earlier save by the
// same page that may still be on its way.
export type SaveKnown = { base: string | null; newId: string | null; own: string | null };
// `other` is set when the note had been changed somewhere else: the words sent were kept as a
// separate note (the value), and `other` is the version that was already stored.
// `gone` is set when the note no longer exists.
export type SaveResult = { ok: true; value: Note; other?: Note } | { ok: false; message: string; gone?: boolean };

// Saves a note's title, words and tags: a new note when there is no id, else that note. A save
// never lands on top of words the page had not seen: those are kept, and the words sent are
// stored as a copy.
export async function saveNote(id: string | null, fields: NoteFields, known: SaveKnown = { base: null, newId: null, own: null }): Promise<SaveResult> {
  const db = await createSupabaseServerClient();
  // P0001 is the demo account's row limit.
  const failed = (action: string, error: { code?: string }) => failure(action, error, error.code === "P0001" ? "The demo holds 200 notes. Delete one to add another." : FAILED);
  const done = (data: unknown): SaveResult => (data ? { ok: true, value: shape(data as Row) } : { ok: false, message: MISSING, gone: true });

  if (id === null) {
    const row: NoteFields & { id?: string } = known.newId ? { ...fields, id: known.newId } : fields;
    const { data, error } = await db.from("notes").insert(row).select(COLUMNS).single();
    if (!error) return done(data);
    // 23505: this new note was already stored by an earlier send from the same page.
    if (error.code !== "23505" || !known.newId) return failed("create", error);
    id = known.newId;
  } else if (known.base !== null) {
    // Only if the note is still as the page last saw it.
    const { data, error } = await db.from("notes").update(fields).eq("id", id).eq("updated_at", known.base).select(COLUMNS).maybeSingle();
    if (error) return failed("update", error);
    if (data) return done(data);
    const now = await db.from("notes").select(COLUMNS).eq("id", id).maybeSingle();
    if (now.error) return failed("get", now.error);
    if (!now.data) return { ok: false, message: MISSING, gone: true };
    const stored = shape(now.data as unknown as Row);
    const same = stored.title === fields.title && stored.body === fields.body;
    if (!same && noteStamp(stored) !== known.own) {
      const copy = await db.from("notes").insert({ ...fields, title: copyTitle(fields) }).select(COLUMNS).single();
      if (copy.error) return failed("copy", copy.error);
      logEvent("notes_kept_both", { action: "update" });
      return { ok: true, value: shape(copy.data as unknown as Row), other: stored };
    }
  }
  const { data, error } = await db.from("notes").update(fields).eq("id", id).select(COLUMNS).maybeSingle();
  if (error) return failed("update", error);
  return done(data);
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
