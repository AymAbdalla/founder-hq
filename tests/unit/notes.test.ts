import { describe, expect, it } from "vitest";
import { NOTE_MAX, noteTask, parseNote } from "@/lib/notes/input";

// Spec P74: a note is plain text of up to 2,000 characters.
describe("parseNote", () => {
  it("keeps the text, trimmed at both ends, with its line breaks", () => {
    expect(parseNote("  Ask Dana about the stall fee\nand the van  ")).toEqual({ ok: true, value: "Ask Dana about the stall fee\nand the van" });
  });
  it("stores a browser's line breaks (CR LF) as plain line breaks", () => {
    expect(parseNote("one\r\ntwo\rthree")).toEqual({ ok: true, value: "one\ntwo\nthree" });
  });
  it("refuses an empty note in words", () => {
    expect(parseNote("   \n ")).toEqual({ ok: false, message: "Write something first." });
    expect(parseNote(undefined)).toEqual({ ok: false, message: "Write something first." });
  });
  it("takes exactly 2,000 characters and refuses 2,001 in words", () => {
    expect(NOTE_MAX).toBe(2000);
    expect(parseNote("a".repeat(2000))).toEqual({ ok: true, value: "a".repeat(2000) });
    expect(parseNote("a".repeat(2001))).toEqual({ ok: false, message: "Keep the note to 2,000 characters or fewer. This one has 2,001." });
  });
});

// Making a note into a to-do: the first line is the title, the whole note goes in the notes
// when the title does not already say all of it.
describe("noteTask", () => {
  it("uses a one-line note as the title, with no notes", () => {
    expect(noteTask("Order more flour")).toEqual({ title: "Order more flour", notes: null });
  });
  it("uses the first line with text as the title and keeps the whole note", () => {
    expect(noteTask("\nCall the printer\nAsk for matte stock")).toEqual({ title: "Call the printer", notes: "Call the printer\nAsk for matte stock" });
  });
  it("cuts a long first line to 200 characters and keeps the whole note", () => {
    const long = "b".repeat(250);
    const made = noteTask(long);
    expect(made.title).toBe(`${"b".repeat(199)}…`);
    expect(made.title).toHaveLength(200);
    expect(made.notes).toBe(long);
  });
});
