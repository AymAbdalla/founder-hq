// Reads a plan or spec written in Markdown and finds its checkbox lines. Pure text in, plain
// facts out: nothing here renders Markdown or touches the database. The text is treated as hostile.
import { TITLE_MAX } from "@/lib/items/input";

export const MAX_CHARS = 200_000;
export const MAX_LINES = 500;
const HEADING_MAX = 100;
// Only this much of one line is read. The patterns in clean() get slow on one very long line
// (the time grows with the square of its length), and a title keeps 200 characters anyway.
export const LINE_MAX = 1000;
const FILE_NAME_MAX = 100;

// The text of a plan line as compared for duplicates: lower case, runs of spaces and tabs as one space.
export function normalizeText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

export type PlanLine = { line: number; title: string; full: string; heading: string | null };
export type PlanFact = { line: number; title: string };
export type PlanRefusal = { line: number; reason: string };
export type PlanParse =
  | { ok: true; items: PlanLine[]; ticked: PlanFact[]; repeated: PlanFact[]; refused: PlanRefusal[]; checkboxLines: number }
  | { ok: false; message: string };

const TASK = /^\s*(?:[-*+]|\d{1,9}[.)])[ \t]+\[([ xX])\](?:[ \t]+(.*))?$/;
const HEADING = /^ {0,3}#{1,6}(?:[ \t]+(.*?))?[ \t]*$/;
const FENCE_OPEN = /^\s*(`{3,}|~{3,})(.*)$/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;

function wellFormed(text: string): string {
  const s = text as string & { toWellFormed?: () => string };
  return typeof s.toWellFormed === "function" ? s.toWellFormed() : text;
}

// Simple inline Markdown down to plain words: links and images keep their text, and the marks
// around bold, italic, struck-through and code text go. Anything else, HTML included, stays as typed.
function clean(raw: string): string {
  let t = wellFormed(raw.slice(0, LINE_MAX)).replace(CONTROL, " ");
  t = t.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1");
  t = t.replace(/(`+)([^`]*?)\1/g, "$2");
  t = t.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, "$1");
  t = t.replace(/(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)/g, "$1");
  t = t.replace(/~~(?=\S)(.+?)(?<=\S)~~/g, "$1");
  t = t.replace(/(?<![\w*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![\w*])/g, "$1");
  t = t.replace(/(?<![\w_])_(?=[^\s_])(.+?)(?<=[^\s_])_(?![\w_])/g, "$1");
  t = t.replace(/\s+/g, " ").trim();
  return /^[\s*_~`]*$/.test(t) ? "" : t;
}

function cut(full: string): string {
  const chars = [...full];
  return chars.length > TITLE_MAX ? `${chars.slice(0, TITLE_MAX - 1).join("")}…` : full;
}

export function parsePlan(text: string): PlanParse {
  if (text.length > MAX_CHARS) return { ok: false, message: `That text is too long. Keep it to 200,000 characters or fewer; this has ${text.length.toLocaleString("en-US")}. Nothing was imported.` };
  const lines = text.split(/\r\n|\r|\n/);

  const items: PlanLine[] = [];
  const ticked: PlanFact[] = [];
  const repeated: PlanFact[] = [];
  const refused: PlanRefusal[] = [];
  const seen = new Set<string>();
  let checkboxLines = 0;
  let heading: string | null = null;
  let fence: { char: string; size: number } | null = null;

  lines.forEach((source, index) => {
    const line = index + 1;
    const open = FENCE_OPEN.exec(source);
    if (fence) {
      // A fence closes on the same mark, at least as long, with nothing after it.
      if (open && open[1][0] === fence.char && open[1].length >= fence.size && open[2].trim() === "") fence = null;
      return;
    }
    if (open && !(open[1][0] === "`" && open[2].includes("`"))) {
      fence = { char: open[1][0], size: open[1].length };
      return;
    }
    const head = HEADING.exec(source);
    if (head) {
      const words = clean((head[1] ?? "").replace(/[ \t]+#+[ \t]*$/, ""));
      heading = words === "" ? null : [...words].slice(0, HEADING_MAX).join("");
      return;
    }
    const task = TASK.exec(source);
    if (!task) return;
    checkboxLines += 1;
    const full = clean(task[2] ?? "");
    if (task[1] !== " ") {
      ticked.push({ line, title: cut(full) });
      return;
    }
    if (full === "") {
      refused.push({ line, reason: (task[2] ?? "").trim() === "" ? "Nothing after the checkbox." : "Nothing readable after the checkbox." });
      return;
    }
    const key = normalizeText(full);
    if (seen.has(key)) {
      repeated.push({ line, title: cut(full) });
      return;
    }
    seen.add(key);
    items.push({ line, title: cut(full), full, heading });
  });

  if (checkboxLines > MAX_LINES) {
    return { ok: false, message: `That plan has ${checkboxLines.toLocaleString("en-US")} checkbox lines. Keep it to ${MAX_LINES} or fewer, or split the file. Nothing was imported.` };
  }
  return { ok: true, items, ticked, repeated, refused, checkboxLines };
}

// The file's name only, never a path, as plain text; null when there is none.
export function safeFileName(name: string | null | undefined): string | null {
  const last = (name ?? "").split(/[\\/]/).pop() ?? "";
  const plain = [...wellFormed(last).replace(CONTROL, " ").trim()].slice(0, FILE_NAME_MAX).join("");
  return plain === "" ? null : plain;
}

// Where an imported item came from, written into its notes as plain text.
export function importNote(fileName: string | null, heading: string | null): string {
  return `Imported from ${fileName ?? "pasted text"}${heading ? ` › ${heading}` : ""}`;
}
