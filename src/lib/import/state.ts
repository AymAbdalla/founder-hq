import type { PlanFact, PlanRefusal } from "./plan";

// What the import page shows after a press of Preview or Import. It carries what was typed, so
// the form can put it back whatever happens (spec P48), and only plain text and numbers.
export type ImportPreview = {
  fresh: PlanFact[]; // will become new items
  existing: PlanFact[]; // imported earlier: skipped
  ticked: PlanFact[]; // ticked in the plan: skipped
  repeated: PlanFact[]; // the same line again in this text: skipped
  refused: PlanRefusal[];
  targetName: string;
};
export type ImportResult = { added: number; already: number; repeated: number; targetName: string; href: string };
export type ImportState = {
  attempt: number;
  text: string;
  fileName: string;
  project: string;
  problem: string | null;
  preview: ImportPreview | null;
  result: ImportResult | null;
};
export const EMPTY_IMPORT: ImportState = { attempt: 0, text: "", fileName: "", project: "", problem: null, preview: null, result: null };

// A text file this big is far over the limit anyway; refuse it before reading it all.
export const FILE_BYTES_MAX = 1_000_000;

// Turns the bytes of a chosen file into text, or says why not. Works in the browser and on the
// server. A file with a NUL character, or bytes that are not UTF-8, is not text.
export function decodePlanBytes(bytes: ArrayBuffer): { ok: true; text: string } | { ok: false; message: string } {
  if (bytes.byteLength > FILE_BYTES_MAX) return { ok: false, message: "That file is too big. A plan file is at most about 200,000 characters. Nothing was imported." };
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (text.includes("\u0000")) throw new Error("not text");
    return { ok: true, text };
  } catch {
    return { ok: false, message: "That file isn't text HQ can read. Choose a Markdown or plain-text file saved as UTF-8." };
  }
}
