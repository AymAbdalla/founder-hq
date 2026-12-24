import { describe, expect, it } from "vitest";
import { githubEnabledFrom, providerId, providersFrom } from "@/lib/supabase/providers";

// Supabase's /auth/v1/settings answer decides whether "Continue with GitHub" is shown.
describe("reading whether GitHub sign-in is on", () => {
  it("is on only when Supabase says github: true", () => {
    expect(githubEnabledFrom({ external: { github: true, email: true } })).toBe(true);
    expect(githubEnabledFrom({ external: { github: false, email: true } })).toBe(false);
    expect(githubEnabledFrom({ external: { email: true } })).toBe(false);
  });

  it("counts an answer it can't read as on, so a hiccup never hides a working sign-in", () => {
    expect(githubEnabledFrom(null)).toBe(true);
    expect(githubEnabledFrom("nonsense")).toBe(true);
    expect(githubEnabledFrom({})).toBe(true);
  });
});

// Slice 38: which of the three provider buttons are shown, and what Supabase calls each.
describe("which sign-in buttons are shown", () => {
  const settings = (external: Record<string, boolean>) => ({ external });
  it("shows a built-in provider only when Supabase says it is on", () => {
    expect(providersFrom(settings({ github: true, google: false }), false, false)).toEqual({ github: true, claude: false, google: false });
    expect(providersFrom(settings({ github: false, google: true }), false, false)).toEqual({ github: false, claude: false, google: true });
  });
  it("shows Claude only when the custom provider is there and enabled", () => {
    expect(providersFrom(settings({ github: true }), true, false).claude).toBe(true);
    expect(providersFrom(settings({ github: true, keycloak: true }), false, false).claude).toBe(false);
  });
  it("keeps GitHub on, and the others off, when Supabase's answer can't be read", () => {
    expect(providersFrom(null, false, false)).toEqual({ github: true, claude: false, google: false });
  });
  it("in the tests' stand-in mode, reads the two built-in stand-ins instead", () => {
    expect(providersFrom(settings({ github: true, keycloak: true, gitlab: false, google: true }), false, true)).toEqual({ github: true, claude: true, google: false });
  });
  it("names the providers as Supabase knows them", () => {
    expect([providerId("github", false), providerId("claude", false), providerId("google", false)]).toEqual(["github", "custom:claude", "google"]);
    expect([providerId("claude", true), providerId("google", true)]).toEqual(["keycloak", "gitlab"]);
  });
});
