import { describe, expect, it } from "vitest";
import { importKey } from "@/lib/import/key";
import { MAX_CHARS, MAX_LINES, importNote, parsePlan, safeFileName } from "@/lib/import/plan";

const ok = (text: string) => {
  const r = parsePlan(text);
  if (!r.ok) throw new Error(`refused: ${r.message}`);
  return r;
};
const titles = (text: string) => ok(text).items.map((i) => i.title);

describe("parsePlan: which lines count", () => {
  it("takes unticked lines with any list marker, including numbered ones", () => {
    const text = ["- [ ] dash", "* [ ] star", "+ [ ] plus", "1. [ ] number dot", "12) [ ] number paren"].join("\n");
    expect(titles(text)).toEqual(["dash", "star", "plus", "number dot", "number paren"]);
  });

  it("skips ticked lines, lower or upper case x, and counts them", () => {
    const r = ok("- [x] done one\n- [X] done two\n- [ ] open");
    expect(r.items.map((i) => i.title)).toEqual(["open"]);
    expect(r.ticked.map((t) => t.title)).toEqual(["done one", "done two"]);
  });

  it("makes nested lines their own items", () => {
    expect(titles("- [ ] parent\n  - [ ] child\n    - [ ] grandchild\n\t* [ ] tabbed")).toEqual(["parent", "child", "grandchild", "tabbed"]);
  });

  it("ignores lines that are not task lines", () => {
    expect(titles("- plain bullet\n[ ] no marker\n- [] empty box\n- [ ]no space\n- [y] other\nsome text - [ ] inside")).toEqual([]);
  });

  it("ignores lines inside fenced code blocks, backtick or tilde, until the matching close", () => {
    const text = ["- [ ] before", "```md", "- [ ] in fence", "```", "- [ ] between", "~~~", "- [ ] in tilde", "~~~", "````", "```", "- [ ] still fenced", "````", "- [ ] after"].join("\n");
    expect(titles(text)).toEqual(["before", "between", "after"]);
  });

  it("reads CRLF and bare CR line endings", () => {
    expect(titles("- [ ] one\r\n- [ ] two\r\n- [x] three\r\n")).toEqual(["one", "two"]);
    expect(titles("- [ ] one\r- [ ] two")).toEqual(["one", "two"]);
  });

  it("refuses a line that is only an empty checkbox, with its line number and a reason", () => {
    const r = ok("# Plan\n- [ ]\n- [ ]   \n- [ ] real");
    expect(r.items.map((i) => i.title)).toEqual(["real"]);
    expect(r.refused).toEqual([
      { line: 2, reason: "Nothing after the checkbox." },
      { line: 3, reason: "Nothing after the checkbox." },
    ]);
  });

  it("refuses a line that is empty once the Markdown marks are removed", () => {
    const r = ok("- [ ] ****\n- [ ] ``\n- [ ] [](http://x.test)");
    expect(r.items).toEqual([]);
    expect(r.refused).toHaveLength(3);
  });
});

describe("parsePlan: headings and notes", () => {
  it("tracks the nearest heading above each line, and none before the first", () => {
    const r = ok("- [ ] first\n# Plan\n## Slices\n- [ ] a\n### Deep\n- [ ] b\n## Next\n- [ ] c");
    expect(r.items.map((i) => [i.title, i.heading])).toEqual([["first", null], ["a", "Slices"], ["b", "Deep"], ["c", "Next"]]);
  });

  it("ignores headings inside code fences and cleans Markdown in headings", () => {
    const r = ok("## **Real** `heading` ##\n```\n# fake\n```\n- [ ] x");
    expect(r.items[0].heading).toBe("Real heading");
  });

  it("builds the note from the file name and heading, as plain text", () => {
    expect(importNote("PLAN.md", "Slices")).toBe("Imported from PLAN.md › Slices");
    expect(importNote("PLAN.md", null)).toBe("Imported from PLAN.md");
    expect(importNote(null, "Slices")).toBe("Imported from pasted text › Slices");
    expect(importNote(null, null)).toBe("Imported from pasted text");
  });

  it("keeps only the file name, never a path", () => {
    expect(safeFileName("C:\\Users\\x\\docs\\SPEC.md")).toBe("SPEC.md");
    expect(safeFileName("/home/x/PLAN.md")).toBe("PLAN.md");
    expect(safeFileName("")).toBeNull();
    expect(safeFileName("a".repeat(300) + ".md")?.length).toBeLessThanOrEqual(100);
  });
});

describe("parsePlan: titles", () => {
  it("reduces simple inline Markdown to plain text", () => {
    expect(titles("- [ ] **Bold** and __strong__ and *em* and _under_ and `code`")).toEqual(["Bold and strong and em and under and code"]);
    expect(titles("- [ ] See [the docs](https://example.test/a_b) now")).toEqual(["See the docs now"]);
    expect(titles("- [ ] ![logo](x.png) added")).toEqual(["logo added"]);
    expect(titles("- [ ] keep snake_case_name and 2 * 3 as is")).toEqual(["keep snake_case_name and 2 * 3 as is"]);
  });

  it("keeps HTML-looking text as literal text", () => {
    expect(titles("- [ ] <b>bold</b> <script>alert(1)</script>")).toEqual(["<b>bold</b> <script>alert(1)</script>"]);
  });

  it("removes control characters", () => {
    expect(titles("- [ ] a\u0007b\u0000c")).toEqual(["a b c"]);
  });

  it("cuts titles over 200 characters to 200 with an ellipsis, and keeps the full text for the key", () => {
    const long = "word ".repeat(80).trim();
    const item = ok(`- [ ] ${long}`).items[0];
    expect([...item.title]).toHaveLength(200);
    expect(item.title.endsWith("…")).toBe(true);
    expect(item.full).toBe(long);
    const exact = "x".repeat(200);
    expect(ok(`- [ ] ${exact}`).items[0].title).toBe(exact);
  });

  it("counts characters, not bytes, when cutting", () => {
    const item = ok(`- [ ] ${"é".repeat(250)}`).items[0];
    expect([...item.title]).toHaveLength(200);
  });
});

describe("parsePlan: duplicates and limits", () => {
  it("turns the same line twice in one text into one item, ignoring case and spacing", () => {
    const r = ok("- [ ] Write  intro\n- [ ] write intro\n  - [ ] WRITE INTRO");
    expect(r.items).toHaveLength(1);
    expect(r.repeated.map((x) => x.line)).toEqual([2, 3]);
  });

  it("refuses text over the character limit", () => {
    const r = parsePlan("x".repeat(MAX_CHARS + 1));
    expect(r.ok).toBe(false);
    expect(parsePlan("x".repeat(MAX_CHARS)).ok).toBe(true);
  });

  it("refuses more than the checkbox line limit, and accepts exactly the limit", () => {
    const make = (n: number) => Array.from({ length: n }, (_, i) => `- [ ] item ${i}`).join("\n");
    expect(parsePlan(make(MAX_LINES)).ok).toBe(true);
    const r = parsePlan(make(MAX_LINES + 1));
    expect(r.ok).toBe(false);
    // Ticked lines count too: they are checkbox lines.
    expect(parsePlan(`${make(MAX_LINES)}\n- [x] one more`).ok).toBe(false);
  });

  it("says plainly what is wrong, and finds nothing in text with no checkboxes", () => {
    const r = parsePlan("x".repeat(MAX_CHARS + 1));
    expect(!r.ok && r.message).toMatch(/200,000/);
    const empty = ok("just words");
    expect(empty.items).toEqual([]);
  });
});

describe("importKey", () => {
  it("is 64 hex characters", () => {
    expect(importKey("inbox", "Write intro")).toMatch(/^[0-9a-f]{64}$/);
  });
  it("is the same for the same text with different case and spacing", () => {
    expect(importKey("inbox", "Write  intro ")).toBe(importKey("inbox", "write intro"));
    expect(importKey("inbox", "Write\tintro")).toBe(importKey("inbox", "WRITE INTRO"));
  });
  it("differs for a different target or different text", () => {
    const project = "3f2b8c1e-5a4d-4e6f-8b7a-1c2d3e4f5a6b";
    expect(importKey("inbox", "a")).not.toBe(importKey(project, "a"));
    expect(importKey("inbox", "a")).not.toBe(importKey("inbox", "b"));
  });
});

describe("parsePlan: hostile long lines", () => {
  it.each([
    ["[", "["],
    ["[a", "[a"],
    ["*a ", "*a "],
    ["_a ", "_a "],
    ["**a ", "**a "],
  ])("reads a 200,000-character line of %j quickly", (_name, piece) => {
    const text = "- [ ] " + piece.repeat(Math.floor((MAX_CHARS - 6) / piece.length));
    const started = performance.now();
    const r = parsePlan(text);
    expect(performance.now() - started).toBeLessThan(500);
    expect(r.ok && r.items.length).toBe(1);
  });

  it("reads only the first 1,000 characters of a line", () => {
    const r = ok("- [ ] " + "word ".repeat(400) + "**tail**");
    expect(r.items[0].full.length).toBeLessThanOrEqual(1000);
    expect(r.items[0].full).not.toContain("tail");
  });
});
