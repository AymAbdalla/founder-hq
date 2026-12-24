import { describe, expect, it } from "vitest";
import { signInStateFrom } from "@/lib/supabase/sign-in-state";

// Every signed-in page asks the sign-in service whether the sign-in is still open. The answer
// is one of three: in, out, or "the service can't say right now". The third must never look
// like being signed out, and a service that never answers must not hold the page for long.
const answer = (user: unknown, error: { status?: number; name?: string } | null) => Promise.resolve({ data: { user }, error });

describe("reading the sign-in service's answer", () => {
  it("is in when the service names the account", async () => {
    expect(await signInStateFrom(answer({ id: "a" }, null))).toBe("in");
  });

  it("is out when the service refuses the sign-in, or there is none", async () => {
    expect(await signInStateFrom(answer(null, { status: 403 }))).toBe("out");
    expect(await signInStateFrom(answer(null, { status: 401 }))).toBe("out");
    expect(await signInStateFrom(answer(null, { name: "AuthSessionMissingError", status: 400 }))).toBe("out");
    expect(await signInStateFrom(answer(null, null))).toBe("out");
  });

  it("is unavailable when the service fails, can't be reached, or throws", async () => {
    expect(await signInStateFrom(answer(null, { status: 500 }))).toBe("unavailable");
    expect(await signInStateFrom(answer(null, { status: 429 }))).toBe("unavailable");
    expect(await signInStateFrom(answer(null, { status: 0, name: "AuthRetryableFetchError" }))).toBe("unavailable");
    expect(await signInStateFrom(answer(null, {}))).toBe("unavailable");
    expect(await signInStateFrom(Promise.reject(new Error("network")))).toBe("unavailable");
  });

  it("gives up on a service that never answers, after the time limit", async () => {
    const started = Date.now();
    expect(await signInStateFrom(new Promise(() => {}), 50)).toBe("unavailable");
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
