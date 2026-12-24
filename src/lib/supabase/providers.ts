import "server-only";
import { customProviderEnabled } from "./admin";
import { supabasePublicKey, supabaseUrl } from "./config";

// The three provider buttons on the sign-in page (spec P2), and what Supabase calls each.
// Claude is a custom OIDC provider (`custom:claude`), as Supabase's "Sign in with Claude" guide
// sets it up. GitHub and Google are built in.
export const PROVIDERS = ["github", "claude", "google"] as const;
export type Provider = (typeof PROVIDERS)[number];
export const PROVIDER_LABEL: Record<Provider, string> = { github: "GitHub", claude: "Claude", google: "Google" };

export function isProvider(value: unknown): value is Provider {
  return typeof value === "string" && (PROVIDERS as readonly string[]).includes(value);
}

// Test mode only (HQ_TEST_SIGN_IN_STANDINS=1, set by the browser tests' server). Supabase
// refuses a custom provider at a local address, so the tests cannot point `custom:claude` at
// their stand-in. In this mode the Claude button uses Supabase's built-in Keycloak provider and
// the Google button its built-in GitLab provider, both pointed at the stand-in.
export function standInMode(): boolean {
  return process.env.HQ_TEST_SIGN_IN_STANDINS === "1";
}

export function providerId(provider: Provider, standIns: boolean): string {
  if (provider === "claude") return standIns ? "keycloak" : "custom:claude";
  if (provider === "google") return standIns ? "gitlab" : "google";
  return "github";
}

// The provider behind one of Supabase's names, for showing an account's sign-in methods.
export function providerFromId(id: string, standIns: boolean): Provider | null {
  return PROVIDERS.find((p) => providerId(p, standIns) === id) ?? null;
}

// Whether Supabase has GitHub sign-in switched on here. Unknown counts as on, so a brief
// failure never hides a working sign-in; the start route then reports any problem in words.
export function githubEnabledFrom(settings: unknown): boolean {
  if (typeof settings !== "object" || settings === null) return true;
  const external = (settings as { external?: unknown }).external;
  if (typeof external !== "object" || external === null) return true;
  return (external as { github?: unknown }).github === true;
}

function builtInOn(settings: unknown, name: string): boolean {
  if (typeof settings !== "object" || settings === null) return false;
  const external = (settings as { external?: unknown }).external;
  if (typeof external !== "object" || external === null) return false;
  return (external as Record<string, unknown>)[name] === true;
}

// Which buttons to show: a provider that is off on this copy of HQ is hidden. `settings` is
// Supabase's /auth/v1/settings answer; `claudeCustom` says whether `custom:claude` exists and is
// enabled. Claude and Google are new here, so when the answer can't be read they stay hidden.
export function providersFrom(settings: unknown, claudeCustom: boolean, standIns: boolean): Record<Provider, boolean> {
  return {
    github: githubEnabledFrom(settings),
    claude: standIns ? builtInOn(settings, "keycloak") : claudeCustom,
    google: builtInOn(settings, standIns ? "gitlab" : "google"),
  };
}

// Checked at most once a minute.
export async function enabledProviders(): Promise<Record<Provider, boolean>> {
  const standIns = standInMode();
  let settings: unknown = null;
  try {
    const response = await fetch(`${supabaseUrl()}/auth/v1/settings`, { headers: { apikey: supabasePublicKey() }, next: { revalidate: 60 } });
    if (response.ok) settings = await response.json();
  } catch {
    settings = null;
  }
  return providersFrom(settings, standIns ? false : await customProviderEnabled("custom:claude"), standIns);
}

export async function githubSignInEnabled(): Promise<boolean> {
  return (await enabledProviders()).github;
}
