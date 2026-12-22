import { describe, expect, it } from "vitest";
import { plainText, readDelivery } from "@/lib/github/payload";

describe("plainText", () => {
  it("turns control characters, including NUL, into spaces and cuts to length", () => {
    expect(plainText("a\u0000b\u0007c\nd", 100)).toBe("a b c d");
    expect(plainText("abcdef", 3)).toBe("abc");
  });
  it("replaces a lone surrogate half and ignores non-text", () => {
    expect(plainText("x\ud800y", 10)).toBe("x\ufffdy");
    expect(plainText(42, 10)).toBe("");
    expect(plainText(null, 10)).toBe("");
  });
});

describe("readDelivery", () => {
  const merged = { action: "closed", repository: { full_name: "o/r" }, pull_request: { number: 7, title: "T", body: "B", merged: true } };

  it("reads a merged pull request", () => {
    expect(readDelivery(merged)).toEqual({ action: "closed", repository: "o/r", number: 7, title: "T", body: "B", merged: true });
  });
  it("is not merged when closed without a merge, or when merged is not a real true", () => {
    expect(readDelivery({ ...merged, pull_request: { ...merged.pull_request, merged: false } }).merged).toBe(false);
    expect(readDelivery({ ...merged, pull_request: { ...merged.pull_request, merged: "true" } }).merged).toBe(false);
    expect(readDelivery({ ...merged, action: "opened" }).merged).toBe(false);
  });
  it("copes with junk", () => {
    for (const junk of [null, 5, "x", [], {}, { pull_request: 3, repository: [] }]) {
      expect(readDelivery(junk).merged).toBe(false);
      expect(readDelivery(junk).title).toBe("");
    }
  });
});
