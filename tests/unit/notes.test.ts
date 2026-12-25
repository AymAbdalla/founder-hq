import { describe, expect, it } from "vitest";
import { dayLabel, editedLabel, groupByDay } from "@/lib/notes/days";
import { NOTE_MAX, NOTE_TITLE_MAX, noteHeading, noteTask, parsePadNote } from "@/lib/notes/input";
import { copyTitle, noteStamp } from "@/lib/notes/input";

const P1 = "11111111-1111-4111-8111-111111111111";

// The always-there pad (plan slices 61 to 64): a note is an optional title, up to 10,000
// characters of words, an optional project and an optional type.
describe("parsePadNote", () => {
  it("keeps the words as typed, with plain line breaks, and trims the title", () => {
    expect(parsePadNote({ title: "  Stall fee ", body: "Ask Dana\r\nand the van\n", project: "", kind: "" })).toEqual({
      ok: true,
      value: { title: "Stall fee", body: "Ask Dana\nand the van\n", project_id: null, kind: null },
    });
  });
  it("takes a project and one of the three types", () => {
    expect(parsePadNote({ title: "", body: "x", project: P1, kind: "later" })).toEqual({ ok: true, value: { title: null, body: "x", project_id: P1, kind: "later" } });
    expect(parsePadNote({ title: "", body: "x", project: "nope", kind: "" })).toEqual({ ok: false, message: "Choose a project from the list." });
    expect(parsePadNote({ title: "", body: "x", project: "", kind: "urgent" })).toEqual({ ok: false, message: "Choose Idea, Note or Later." });
  });
  it("a title alone is a note; nothing at all is refused in words", () => {
    expect(parsePadNote({ title: "Only a title", body: "  ", project: "", kind: "" })).toEqual({ ok: true, value: { title: "Only a title", body: "", project_id: null, kind: null } });
    expect(parsePadNote({ title: " ", body: " \n ", project: "", kind: "" })).toEqual({ ok: false, message: "Write a title or a few words first." });
    expect(parsePadNote({})).toEqual({ ok: false, message: "Write a title or a few words first." });
  });
  it("takes exactly 10,000 characters and a 120-character title, and refuses one more in words", () => {
    expect(NOTE_MAX).toBe(10000);
    expect(NOTE_TITLE_MAX).toBe(120);
    expect(parsePadNote({ title: "t".repeat(120), body: "a".repeat(10000), project: "", kind: "" }).ok).toBe(true);
    expect(parsePadNote({ title: "", body: "a".repeat(10001), project: "", kind: "" })).toEqual({ ok: false, message: "Keep the note to 10,000 characters or fewer. This one has 10,001." });
    expect(parsePadNote({ title: "t".repeat(121), body: "a", project: "", kind: "" })).toEqual({ ok: false, message: "Keep the title to 120 characters or fewer. This one has 121." });
  });
});

describe("noteHeading", () => {
  it("is the title, or else the first line with words", () => {
    expect(noteHeading({ title: "Stall fee", body: "Ask Dana" })).toBe("Stall fee");
    expect(noteHeading({ title: null, body: "\n  Ask Dana\nand the van" })).toBe("Ask Dana");
  });
});

// Notes are grouped by the day they were last edited, on the account's own calendar.
describe("days", () => {
  const zone = "America/New_York";
  it("names today and yesterday, then the weekday and date, with the year when it differs", () => {
    expect(dayLabel("2026-12-25", "2026-12-25")).toBe("Today");
    expect(dayLabel("2026-12-24", "2026-12-25")).toBe("Yesterday");
    expect(dayLabel("2026-12-22", "2026-12-25")).toBe("Tue, Dec 22");
    expect(dayLabel("2025-12-30", "2026-12-25")).toBe("Tue, Dec 30, 2025");
  });
  it("shows the time for a note edited today and the date for an older one", () => {
    expect(editedLabel("2026-12-25T15:41:00Z", zone, "2026-12-25")).toBe("10:41 AM");
    expect(editedLabel("2026-12-22T15:41:00Z", zone, "2026-12-25")).toBe("Dec 22");
    expect(editedLabel("2025-12-30T15:41:00Z", zone, "2026-12-25")).toBe("Dec 30, 2025");
  });
  it("groups newest day first, on the zone's calendar, keeping the order inside a day", () => {
    const notes = [
      { id: "a", updated_at: "2026-12-25T15:00:00Z" },
      { id: "b", updated_at: "2026-12-25T03:00:00Z" }, // still Dec 24 in New York
      { id: "c", updated_at: "2026-12-24T20:00:00Z" },
    ];
    expect(groupByDay(notes, zone).map((g) => [g.day, g.notes.map((n) => n.id)])).toEqual([
      ["2026-12-25", ["a"]],
      ["2026-12-24", ["b", "c"]],
    ]);
  });
});

// Making a note into a to-do: the first line is the title, the whole note goes in the notes
// when the title does not already say all of it.
describe("noteTask", () => {
  it("uses a one-line note as the title, with no notes", () => {
    expect(noteTask({ title: null, body: "Order more flour" })).toEqual({ title: "Order more flour", notes: null });
  });
  it("uses the first line with text as the title and keeps the whole note", () => {
    expect(noteTask({ title: null, body: "\nCall the printer\nAsk for matte stock" })).toEqual({ title: "Call the printer", notes: "Call the printer\nAsk for matte stock" });
  });
  it("cuts a long first line to 200 characters and keeps the whole note", () => {
    const long = "b".repeat(250);
    const made = noteTask({ title: null, body: long });
    expect(made.title).toBe(`${"b".repeat(199)}…`);
    expect(made.title).toHaveLength(200);
    expect(made.notes).toBe(long);
  });
  it("takes bold and highlight marks out of the task, and keeps bullets as dashes", () => {
    expect(noteTask({ title: null, body: "==Call== the **printer**\n- matte\n- **A3**" })).toEqual({ title: "Call the printer", notes: "Call the printer\n- matte\n- A3" });
    expect(noteHeading({ title: null, body: "- **First** bullet" })).toBe("First bullet");
  });
  it("uses the note's own title when it has one, and keeps the words as the task's notes", () => {
    expect(noteTask({ title: "Stall fee", body: "Ask Dana\nand the van" })).toEqual({ title: "Stall fee", notes: "Ask Dana\nand the van" });
    expect(noteTask({ title: "Stall fee", body: "" })).toEqual({ title: "Stall fee", notes: null });
  });
});

describe("keeping both versions", () => {
  it("names the copy after the note, within the title limit", () => {
    expect(copyTitle({ title: "Launch list", body: "x" })).toBe("Launch list (copy)");
    expect(copyTitle({ title: null, body: "\n**First** line\nsecond" })).toBe("First line (copy)");
    const long = copyTitle({ title: "t".repeat(120), body: "" });
    expect(long).toHaveLength(120);
    expect(long.endsWith("… (copy)")).toBe(true);
  });
  it("gives the same fingerprint only to the same title and words", () => {
    const a = noteStamp({ title: "T", body: "words" });
    expect(noteStamp({ title: "T", body: "words" })).toBe(a);
    expect(noteStamp({ title: "T", body: "words!" })).not.toBe(a);
    expect(noteStamp({ title: null, body: "T\nwords" })).not.toBe(a);
    expect(a).toMatch(/^\d{1,6}\.[0-9a-z]{1,8}$/);
  });
});
