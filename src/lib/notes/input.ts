import { TITLE_MAX } from "@/lib/items/input";

// Scratch pad (spec P74): a note is plain text of up to 2,000 characters.
export const NOTE_MAX = 2000;
export type NoteParse = { ok: true; value: string } | { ok: false; message: string };

const NOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isNoteId = (v: unknown): v is string => typeof v === "string" && NOTE_ID.test(v);

export function parseNote(raw: unknown): NoteParse {
  // A browser sends a text box's line breaks as CR LF; they are stored as plain line breaks.
  const text = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").trim() : "";
  if (text === "") return { ok: false, message: "Write something first." };
  if (text.length > NOTE_MAX) {
    return { ok: false, message: `Keep the note to 2,000 characters or fewer. This one has ${text.length.toLocaleString("en-US")}.` };
  }
  return { ok: true, value: text };
}

// The to-do a note becomes: its first line with text is the title (cut to fit), and the whole
// note is kept in the to-do's notes whenever the title does not already say all of it.
export function noteTask(body: string): { title: string; notes: string | null } {
  const text = body.trim();
  const first = text.split("\n").map((line) => line.trim()).find((line) => line !== "") ?? "";
  const title = first.length > TITLE_MAX ? `${first.slice(0, TITLE_MAX - 1)}…` : first;
  return { title, notes: title === text ? null : text };
}
