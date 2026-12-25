import "server-only";
import { saveNote, type Note } from "./data";
import { isNoteId, parsePadNote } from "./input";

// One save from the scratch pad, checked. Used by the pad's own action and by the route a
// closing page sends its last words to, so both follow the same rules.
export type PadNoteInput = {
  id: string | null;
  title: string;
  body: string;
  project: string;
  kind: string;
  // What the page knew when it sent this; see SaveKnown in data.ts.
  base?: string | null;
  newId?: string | null;
  own?: string | null;
};
export type PadSaveResult = { ok: true; note: Note; other?: Note } | { ok: false; message: string; gone?: boolean };

const MISSING = "That note doesn't exist any more.";
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
const STAMP = /^\d{1,6}\.[0-9a-z]{1,8}$/;

export async function savePadNote(input: PadNoteInput): Promise<PadSaveResult> {
  const id = input?.id ?? null;
  if (id !== null && !isNoteId(id)) return { ok: false, message: MISSING };
  const parsed = parsePadNote({ title: input?.title, body: input?.body, project: input?.project, kind: input?.kind });
  if (!parsed.ok) return parsed;
  const known = {
    base: typeof input.base === "string" && TIME.test(input.base) ? input.base : null,
    newId: isNoteId(input.newId) ? input.newId : null,
    own: typeof input.own === "string" && STAMP.test(input.own) ? input.own : null,
  };
  const saved = await saveNote(id, parsed.value, known);
  return saved.ok ? { ok: true, note: saved.value, other: saved.other } : saved;
}
