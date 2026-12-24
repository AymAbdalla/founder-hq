import { randomInt } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { FAKE_GITHUB_ORIGIN, STANDIN_CLAUDE, STANDIN_GOOGLE, approveOnFakeGitHub, type FakeGitHubUser } from "./fake-github";
import { sqlRows, sqlText } from "./db";

// Walks a provider sign-in like a browser would, hop by hop, with the tests' stand-in playing
// the provider's page where the person says yes. Needs `npm run supabase:github-fake`.
// In the tests, HQ's Claude button goes through Supabase's built-in Keycloak provider and its
// Google button through the built-in GitLab provider (see tests/support/fake-github.ts).
export type Provider = "github" | "claude" | "google";
export const PROVIDERS: Provider[] = ["github", "claude", "google"];
const ORIGIN: Record<Provider, string> = { github: FAKE_GITHUB_ORIGIN, claude: STANDIN_CLAUDE, google: STANDIN_GOOGLE };
export const SUPABASE_NAME: Record<Provider, string> = { github: "github", claude: "keycloak", google: "gitlab" };

// Random ids, so test runs side by side never invent the same person.
export const providerUser = (email: string, verified: boolean): FakeGitHubUser => {
  const id = randomInt(1, 2_000_000_000);
  return { id, login: `tester${id}`, email, verified };
};

// `start` is HQ's own address that begins the sign-in, or the linking of one more method.
export async function signInWith(page: Page, provider: Provider, user: FakeGitHubUser, start = `/auth/${provider}`) {
  const hq = await page.request.get(start, { maxRedirects: 0 });
  // Signing in goes HQ -> Supabase -> provider. Adding a method skips the middle hop: Supabase
  // hands HQ the provider's address directly.
  const first = hq.headers()["location"];
  const direct = first.startsWith(ORIGIN[provider]);
  const there = new URL(direct ? first : (await page.request.get(first, { maxRedirects: 0 })).headers()["location"]);
  if (!there.toString().startsWith(ORIGIN[provider])) {
    throw new Error("Local Supabase is not using the tests' stand-in. Run `npm run supabase:github-fake`, then try again.");
  }
  const back = new URL(there.searchParams.get("redirect_uri")!);
  back.searchParams.set("code", await approveOnFakeGitHub(user));
  back.searchParams.set("state", there.searchParams.get("state")!);
  const returned = await page.request.get(back.toString(), { maxRedirects: 0 });
  const toHq = returned.headers()["location"];
  expect(toHq, "Supabase sends the person back to HQ's own callback").toMatch(/^http:\/\/localhost:3100\/auth\/callback\?/);
  await page.goto(toHq);
}

export const accountsWithEmail = (email: string) =>
  sqlRows(`select u.id, array_agg(i.provider order by i.provider) as providers
           from auth.users u join auth.identities i on i.user_id = u.id
           where lower(u.email) = lower(${sqlText(email)}) group by u.id`);
export const ownerOf = (provider: Provider, user: FakeGitHubUser) =>
  sqlRows(`select user_id from auth.identities where provider = ${sqlText(SUPABASE_NAME[provider])} and provider_id = ${sqlText(String(user.id))}`);
