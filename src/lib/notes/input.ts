import { TITLE_MAX } from "@/lib/items/input";
import { isProjectId } from "@/lib/projects/input";
import { plainText, withoutInlineMarks } from "./marks";

// Scratch pad (spec P74, plan slices 60 to 65): a note is an optional title, up to 10,000
// characters of words, an optional project and an optional type. Pure, so the browser and the
// server use the same rules.
export const NOTE_MAX = 10000;
export const NOTE_TITLE_MAX = 120;
export const NOTE_KINDS = ["idea", "note", "later"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
export const KIND_LABEL: Record<NoteKind, string> = { idea: "Idea", note: "Note", later: "Later" };
export const isNoteKind = (v: unknown): v is NoteKind => typeof v === "string" && (NOTE_KINDS as readonly string[]).includes(v);

export type NoteFields = { title: string | null; body: string; project_id: string | null; kind: NoteKind | null };
export type NoteParse = { ok: true; value: NoteFields } | { ok: false; message: string };

const NOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isNoteId = (v: unknown): v is string => typeof v === "string" && NOTE_ID.test(v);

const count = (n: number) => n.toLocaleString("en-US");

export function parsePadNote(raw: Record<string, unknown>): NoteParse {
  const title = typeof raw.title === "string" ? raw.title.replace(/\s+/g, " ").trim() : "";
  // A browser sends line breaks as CR LF; they are stored as plain line breaks.
  const typed = typeof raw.body === "string" ? raw.body.replace(/\r\n?/g, "\n") : "";
  const body = typed.trim() === "" ? "" : typed;
  if (title === "" && body === "") return { ok: false, message: "Write a title or a few words first." };
  if (title.length > NOTE_TITLE_MAX) return { ok: false, message: `Keep the title to 120 characters or fewer. This one has ${count(title.length)}.` };
  if (body.length > NOTE_MAX) return { ok: false, message: `Keep the note to 10,000 characters or fewer. This one has ${count(body.length)}.` };
  const project = typeof raw.project === "string" ? raw.project : "";
  if (project !== "" && !isProjectId(project)) return { ok: false, message: "Choose a project from the list." };
  const kind = typeof raw.kind === "string" ? raw.kind : "";
  if (kind !== "" && !isNoteKind(kind)) return { ok: false, message: "Choose Idea, Note or Later." };
  return { ok: true, value: { title: title === "" ? null : title, body, project_id: project === "" ? null : project, kind: kind === "" ? null : (kind as NoteKind) } };
}

const firstLine = (body: string) => body.split("\n").map((line) => line.trim()).find((line) => line !== "") ?? "";

// What a note is called in a list: its title, or else its first line with words.
export function noteHeading(note: { title: string | null; body: string }): string {
  return note.title ?? plainText(firstLine(note.body));
}

// The to-do a note becomes: its title (or its first line with words, cut to fit), and the
// words are kept in the to-do's notes whenever the title does not already say all of them.
export function noteTask(note: { title: string | null; body: string }): { title: string; notes: string | null } {
  // A task's notes are plain text, so bold and highlight marks are taken out; bullets stay as dashes.
  const text = withoutInlineMarks(note.body).trim();
  const first = note.title ?? plainText(firstLine(text));
  const title = first.length > TITLE_MAX ? `${first.slice(0, TITLE_MAX - 1)}…` : first;
  return { title, notes: text === "" || title === text ? null : text };
}

// A short fingerprint of a note's title and words. A page that is closing sends its last save
// while an earlier one may still be on its way; the fingerprint lets the server recognise that
// earlier save as this page's own and not as a change made somewhere else.
export function noteStamp(note: { title: string | null; body: string }): string {
  const text = `${note.title ?? ""}\n${note.body}`;
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}.${hash.toString(36)}`;
}

// What the copy is called when two versions of a note are both kept.
export function copyTitle(note: { title: string | null; body: string }): string {
  const end = " (copy)";
  const name = noteHeading(note) || "Note";
  return `${name.length > NOTE_TITLE_MAX - end.length ? `${name.slice(0, NOTE_TITLE_MAX - end.length - 1)}…` : name}${end}`;
}
