import { describe, expect, it } from "vitest";
import { FLOW_LABEL, flowStatus, frees, linkIndex, linkWords, type LinkItem } from "@/lib/items/links";

// Slice 42: Waiting or Ready, holding up, and how many tasks finishing one would free.
// Expected values are worked out by hand from the chains written in each test.
function t(id: string, waits: string[] = [], over: Partial<LinkItem> = {}): LinkItem {
  return { id, state: "todo", done_at: null, waitsOn: waits.map((w) => ({ id: w, title: w, done: false })), ...over };
}
const done = (id: string): LinkItem => ({ id, state: "done", done_at: "2026-12-20T00:00:00Z", waitsOn: [] });

describe("flowStatus", () => {
  it("is Waiting while something it waits on is open, Ready otherwise", () => {
    expect(flowStatus(t("b", ["a"]))).toBe("waiting");
    expect(flowStatus(t("a"))).toBe("ready");
    expect(flowStatus({ ...t("b"), waitsOn: [{ id: "a", title: "a", done: true }] })).toBe("ready");
  });
  it("Doing and Done win over waiting", () => {
    expect(flowStatus(t("b", ["a"], { state: "doing" }))).toBe("doing");
    expect(flowStatus(done("a"))).toBe("done");
  });
  it("has a word for every status", () => {
    expect(FLOW_LABEL).toEqual({ waiting: "Waiting", ready: "Ready", doing: "Doing", done: "Done" });
  });
});

describe("linkIndex", () => {
  // a <- b <- c, a <- d, and e waits on b and d. x stands alone.
  const items = [t("a"), t("b", ["a"]), t("c", ["b"]), t("d", ["a"]), t("e", ["b", "d"]), t("x")];
  const index = linkIndex(items);

  it("lists the open tasks a task holds up, directly", () => {
    expect(index.holds("a").map((i) => i.id).sort()).toEqual(["b", "d"]);
    expect(index.holds("b").map((i) => i.id).sort()).toEqual(["c", "e"]);
    expect(index.holds("x")).toEqual([]);
  });
  it("counts everything down the chain once", () => {
    expect(frees(index, "a")).toBe(4); // b, c, d, e (e reached twice, counted once)
    expect(frees(index, "b")).toBe(2);
    expect(frees(index, "d")).toBe(1);
    expect(frees(index, "x")).toBe(0);
  });
  it("leaves out tasks that are already done", () => {
    const withDone = linkIndex([t("a"), { ...t("b", ["a"]), state: "done", done_at: "2026-12-20T00:00:00Z" }, t("c", ["b"])]);
    expect(withDone.holds("a")).toEqual([]);
    expect(frees(withDone, "a")).toBe(0);
  });
  it("walks 2,000 tasks in a chain without trouble", () => {
    const chain = Array.from({ length: 2000 }, (_, i) => t(`n${i}`, i === 0 ? [] : [`n${i - 1}`]));
    expect(frees(linkIndex(chain), "n0")).toBe(1999);
  });
});

describe("linkWords", () => {
  it("says the counts in words, and nothing when there are none", () => {
    expect(linkWords({ waitingOn: 2, holdingUp: 3 })).toEqual(["Waiting on 2", "Holding up 3"]);
    expect(linkWords({ waitingOn: 0, holdingUp: 1 })).toEqual(["Holding up 1"]);
    expect(linkWords({ waitingOn: 0, holdingUp: 0 })).toEqual([]);
  });
});
