import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkPassword, isKnownFromLeak, PASSWORD_MIN } from "@/lib/auth/password";

// Slice 38, spec P2: a new password is checked against a list of leaked passwords by partial
// hash. Only the first 5 characters of the SHA-1 hash leave HQ; the password never does.
const sha1 = (text: string) => createHash("sha1").update(text).digest("hex").toUpperCase();
const sample = "made-up-sample-value";

function fakeList(lines: string[], seen: string[] = []) {
  return async (url: string | URL | Request, init?: RequestInit) => {
    seen.push(String(url), JSON.stringify(init?.headers ?? {}));
    return new Response(lines.join("\r\n"), { status: 200 });
  };
}

describe("the leaked-password check", () => {
  it("sends only the first 5 characters of the hash, and asks for padding", async () => {
    const seen: string[] = [];
    await isKnownFromLeak(sample, fakeList([], seen), "https://list.example.test/range/");
    expect(seen[0]).toBe(`https://list.example.test/range/${sha1(sample).slice(0, 5)}`);
    expect(seen.join(" ")).not.toContain(sha1(sample).slice(5));
    expect(seen.join(" ")).not.toContain(sample);
    expect(seen[1]).toContain("Add-Padding");
  });

  it("says yes when the rest of the hash is on the list with a count above 0", async () => {
    const hash = sha1(sample);
    expect(await isKnownFromLeak(sample, fakeList([`${"0".repeat(35)}:3`, `${hash.slice(5)}:12`]))).toBe(true);
    expect(await isKnownFromLeak(sample, fakeList([`${hash.slice(5).toLowerCase()}:1`]))).toBe(true);
  });

  it("says no for other endings and for a padded line with a count of 0", async () => {
    const hash = sha1(sample);
    expect(await isKnownFromLeak(sample, fakeList([`${"A".repeat(35)}:9`]))).toBe(false);
    expect(await isKnownFromLeak(sample, fakeList([`${hash.slice(5)}:0`]))).toBe(false);
  });

  it("answers null, not yes or no, when the list can't be reached", async () => {
    expect(await isKnownFromLeak(sample, async () => new Response("", { status: 503 }))).toBeNull();
    expect(await isKnownFromLeak(sample, async () => { throw new Error("offline"); })).toBeNull();
  });
});

describe("the password rules", () => {
  const clean = fakeList([]);
  it("needs at least 10 characters", async () => {
    expect(PASSWORD_MIN).toBe(10);
    expect(await checkPassword("nine-char", clean)).toBe("Use at least 10 characters.");
    expect(await checkPassword(123, clean)).toBe("Use at least 10 characters.");
    expect(await checkPassword("ten-chars!", clean)).toBeNull();
  });
  it("refuses more than 72 bytes, which the sign-in service would cut short", async () => {
    expect(await checkPassword("é".repeat(37), clean)).toMatch(/72/);
  });
  it("refuses a leaked password in words", async () => {
    expect(await checkPassword(sample, fakeList([`${sha1(sample).slice(5)}:4`]))).toMatch(/data leak/);
  });
  it("accepts the password when the list can't be reached", async () => {
    expect(await checkPassword(sample, async () => new Response("", { status: 500 }))).toBeNull();
  });
});
