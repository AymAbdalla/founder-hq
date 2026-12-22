import { describe, expect, it } from "vitest";
import { MAX_REFS, findRefs, matchPullRequest, normalizeTitle, type Candidate } from "@/lib/github/match";

const item = (id: string, refNumber: number, title: string, extra: Partial<Candidate> = {}): Candidate => ({
  id,
  refNumber,
  title,
  done: false,
  archived: false,
  ...extra,
});

describe("findRefs", () => {
  it.each([
    ["Fix HQ-12", [12]],
    ["fix hq-12 and Hq-7", [12, 7]],
    ["(HQ-12)", [12]],
    ["[HQ-12]: thing", [12]],
    ["done: HQ-12.", [12]],
    ["feat/HQ-12", [12]],
    ["HQ-12\nHQ-12", [12]],
  ])("finds the reference in %j", (text, expected) => {
    expect(findRefs(text)).toEqual(expected);
  });

  it.each([
    "XHQ-12",
    "xhq-12",
    "HQ-12a",
    "HQ-12_x",
    "HQ-",
    "HQ-0",
    "HQ-012",
    "HQ12",
    "HQ - 12",
    "ABC-HQ-12",
    "HQ-12-3",
    "HQ-12-fix",
    "HQ-1234567890123",
    "HQ-1.5",
    "",
  ])("does not treat %j as a reference", (text) => {
    // "HQ-1.5" reads as HQ-1 followed by ".5": a decimal is part of the number, so it is refused too.
    expect(findRefs(text)).toEqual([]);
  });

  it("keeps at most the first MAX_REFS different references", () => {
    const text = Array.from({ length: 40 }, (_, i) => `HQ-${i + 1}`).join(" ");
    const refs = findRefs(text);
    expect(refs).toHaveLength(MAX_REFS);
    expect(refs[0]).toBe(1);
  });
});

describe("normalizeTitle", () => {
  it("trims, lowercases and collapses whitespace, and nothing more", () => {
    expect(normalizeTitle("  Ship   The\tPlan \n")).toBe("ship the plan");
    expect(normalizeTitle("feat: Ship it")).toBe("feat: ship it");
    expect(normalizeTitle("fix(scope): thing")).toBe("fix(scope): thing");
  });
});

describe("matchPullRequest by reference", () => {
  const items = [item("a", 12, "Write docs"), item("b", 13, "Fix bug"), item("c", 123, "Other")];

  it("ticks the open item that is named in the title", () => {
    expect(matchPullRequest({ title: "Docs, closes HQ-12", body: "" }, items)).toEqual({ outcome: "ticked", itemIds: ["a"] });
  });

  it("ticks the item named in the description", () => {
    expect(matchPullRequest({ title: "Docs", body: "Thanks all.\nCloses hq-13" }, items)).toEqual({ outcome: "ticked", itemIds: ["b"] });
    expect(matchPullRequest({ title: "Docs", body: "fixes: HQ-13 and resolved HQ-12" }, items)).toEqual({ outcome: "ticked", itemIds: ["b", "a"] });
  });

  it("ticks nothing when the description only mentions a reference", () => {
    expect(matchPullRequest({ title: "Docs", body: "Part of hq-13" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
    expect(matchPullRequest({ title: "Docs", body: "Follow-up to HQ-12, not closing it" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
    expect(matchPullRequest({ title: "Docs", body: "prefixes HQ-12" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("ticks nothing for a pull request that reverts another", () => {
    expect(matchPullRequest({ title: 'Revert "Docs (HQ-12)"', body: "Closes HQ-13" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
    expect(matchPullRequest({ title: "revert: docs HQ-12", body: "" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("ticks every open item named, once each", () => {
    const result = matchPullRequest({ title: "HQ-12 HQ-13", body: "HQ-12 again" }, items);
    expect(result).toEqual({ outcome: "ticked", itemIds: ["a", "b"] });
  });

  it("does not let HQ-123 tick item 12, or HQ-12 tick item 123", () => {
    expect(matchPullRequest({ title: "HQ-123", body: "" }, [item("a", 12, "x")])).toEqual({ outcome: "no_match", itemIds: [] });
    expect(matchPullRequest({ title: "HQ-12", body: "" }, [item("c", 123, "x")])).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("ignores a reference to an item that does not exist, but still ticks the others", () => {
    expect(matchPullRequest({ title: "HQ-999 and HQ-12", body: "" }, items)).toEqual({ outcome: "ticked", itemIds: ["a"] });
    expect(matchPullRequest({ title: "HQ-999", body: "" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("says already_done when every item named is done", () => {
    const done = [item("a", 12, "x", { done: true })];
    expect(matchPullRequest({ title: "HQ-12", body: "" }, done)).toEqual({ outcome: "already_done", itemIds: [] });
  });

  it("ticks the open one when one named item is done and another is open", () => {
    const mixed = [item("a", 12, "x", { done: true }), item("b", 13, "y")];
    expect(matchPullRequest({ title: "HQ-12 HQ-13", body: "" }, mixed)).toEqual({ outcome: "ticked", itemIds: ["b"] });
  });

  it("never ticks an item in an archived project", () => {
    const archived = [item("a", 12, "x", { archived: true })];
    expect(matchPullRequest({ title: "HQ-12", body: "" }, archived)).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("a reference stops the title rule: a title match is not used when a reference is present", () => {
    const both = [item("a", 12, "Same title"), item("b", 13, "Same title")];
    expect(matchPullRequest({ title: "Same title", body: "HQ-999" }, both)).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("reads only the first 20,000 characters of the description", () => {
    const far = "x".repeat(20_000) + " closes HQ-12";
    expect(matchPullRequest({ title: "t", body: far }, items)).toEqual({ outcome: "no_match", itemIds: [] });
    const near = "x".repeat(19_980) + " closes HQ-12";
    expect(matchPullRequest({ title: "t", body: near }, items)).toEqual({ outcome: "ticked", itemIds: ["a"] });
  });

  it("reads only the first 300 characters of the title", () => {
    expect(matchPullRequest({ title: "x".repeat(300) + " HQ-12", body: "" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("ticks at most 20 items from one delivery", () => {
    const many = Array.from({ length: 30 }, (_, i) => item(`i${i + 1}`, i + 1, `t${i + 1}`));
    const title = many.map((m) => `HQ-${m.refNumber}`).join(" ");
    const result = matchPullRequest({ title, body: "" }, many);
    expect(result.itemIds).toHaveLength(MAX_REFS);
  });
});

describe("matchPullRequest by title", () => {
  it("ticks the one open item with the same title, ignoring case and extra spaces", () => {
    const items = [item("a", 1, "Write the   docs"), item("b", 2, "Other")];
    expect(matchPullRequest({ title: "  write the DOCS ", body: "no refs" }, items)).toEqual({ outcome: "ticked", itemIds: ["a"] });
  });

  it("does not strip a conventional-commit prefix", () => {
    const items = [item("a", 1, "Write the docs")];
    expect(matchPullRequest({ title: "feat: Write the docs", body: "" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
    expect(matchPullRequest({ title: "fix(scope): Write the docs", body: "" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("is a partial match? No: a longer or shorter title does not match", () => {
    const items = [item("a", 1, "Write the docs")];
    expect(matchPullRequest({ title: "Write the docs now", body: "" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
    expect(matchPullRequest({ title: "Write the", body: "" }, items)).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("is ambiguous when two open items share the title, and ticks nothing", () => {
    const items = [item("a", 1, "Same"), item("b", 2, "same")];
    expect(matchPullRequest({ title: "SAME", body: "" }, items)).toEqual({ outcome: "ambiguous", itemIds: [] });
  });

  it("a done item with the same title does not count, and an archived one does not either", () => {
    const items = [item("a", 1, "Same", { done: true }), item("b", 2, "Same"), item("c", 3, "Same", { archived: true })];
    expect(matchPullRequest({ title: "Same", body: "" }, items)).toEqual({ outcome: "ticked", itemIds: ["b"] });
  });

  it("is no_match when only a done item has the title", () => {
    expect(matchPullRequest({ title: "Same", body: "" }, [item("a", 1, "Same", { done: true })])).toEqual({ outcome: "no_match", itemIds: [] });
  });

  it("never matches an empty title", () => {
    expect(matchPullRequest({ title: "   ", body: "" }, [item("a", 1, "   x".trim())])).toEqual({ outcome: "no_match", itemIds: [] });
  });
});
