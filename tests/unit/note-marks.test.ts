import { describe, expect, it } from "vitest";
import { parseInline, parseMarks, plainText } from "@/lib/notes/marks";

// Plan slice 64: bold, highlight and bullets are stored as plain text with small marks, and
// turned into a tree HQ draws itself. No HTML is ever made from a note.
const t = (v: string) => ({ t: "text", v });

describe("parseInline", () => {
  it("reads bold and highlight, and leaves plain words alone", () => {
    expect(parseInline("plain words")).toEqual([t("plain words")]);
    expect(parseInline("==She== hates **fees** a lot")).toEqual([{ t: "hl", c: [t("She")] }, t(" hates "), { t: "b", c: [t("fees")] }, t(" a lot")]);
  });
  it("reads one inside the other", () => {
    expect(parseInline("==check **this** first==")).toEqual([{ t: "hl", c: [t("check "), { t: "b", c: [t("this")] }, t(" first")] }]);
  });
  it("keeps marks that are never closed, or wrap nothing, as the characters typed", () => {
    expect(parseInline("2 ** 3 is 8")).toEqual([t("2 ** 3 is 8")]);
    expect(parseInline("a == b")).toEqual([t("a == b")]);
    expect(parseInline("****")).toEqual([t("****")]);
  });
  it("treats HTML as ordinary characters", () => {
    expect(parseInline("<b>x</b> **<img onerror=1>**")).toEqual([t("<b>x</b> "), { t: "b", c: [t("<img onerror=1>")] }]);
  });
});

describe("parseMarks", () => {
  it("makes a paragraph of each line and a list of each run of lines starting with a dash", () => {
    expect(parseMarks("Intro\n- one\n- **two**\n\nAfter")).toEqual([
      { t: "p", c: [t("Intro")] },
      { t: "ul", items: [[t("one")], [{ t: "b", c: [t("two")] }]] },
      { t: "p", c: [] },
      { t: "p", c: [t("After")] },
    ]);
  });
  it("needs a space after the dash, so a negative number is not a bullet", () => {
    expect(parseMarks("-5 degrees")).toEqual([{ t: "p", c: [t("-5 degrees")] }]);
  });
});

describe("plainText", () => {
  it("gives the words on one line, without the marks", () => {
    expect(plainText("==She== hates **fees**\n- Flat price\n- PDF\n\n")).toBe("She hates fees · Flat price · PDF");
    expect(plainText("2 ** 3")).toBe("2 ** 3");
  });
});
