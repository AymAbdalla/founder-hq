import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import type { Provider as SupabaseProvider } from "@supabase/supabase-js";
import { logEvent } from "@/lib/log";
import { authCookieOptions } from "@/lib/supabase/config";
import { enabledProviders, isProvider, providerId, standInMode } from "@/lib/supabase/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Starts "Continue with GitHub", "Continue with Claude" or "Continue with Google". Supabase
// stores a one-time proof (PKCE) in a cookie and returns the provider's sign-in address. The
// person comes back to /auth/callback.
//
// With ?link=1 it adds the provider to the signed-in account as one more way in (Settings,
// "Sign-in methods"). That is refused when another site sent the browser here, and for a demo
// account, and it first asks for proof when the sign-in is more than a few minutes old.
//
// A short-lived cookie remembers which button was pressed, so the callback can say in words
// which provider had a problem. It holds only the provider's name.
export const START_COOKIE = "hq-auth-start";

export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!isProvider(provider)) return new Response(null, { status: 404 });
  const linking = request.nextUrl.searchParams.get("link") === "1";
  const site = request.headers.get("sec-fetch-site");
  if (linking && site !== null && site !== "same-origin") redirect("/settings/sign-in?error=link");

  if (!(await enabledProviders())[provider]) redirect(linking ? "/settings/sign-in?error=link" : `/sign-in?error=${provider}-off`);

  const supabase = await createSupabaseServerClient();
  const id = providerId(provider, standInMode()) as SupabaseProvider;
  const options = { redirectTo: `${request.nextUrl.origin}/auth/callback`, skipBrowserRedirect: true };
  if (linking) {
    const { data: claims } = await supabase.auth.getClaims();
    if (!claims?.claims) redirect("/sign-in");
    // A demo is a throwaway account with no sign-in methods: adding one would turn it into a
    // real account without the sign-up steps.
    if (claims.claims.is_anonymous === true) redirect("/settings/sign-in?error=link");
    // Adding a method needs proof of who is asking: a sign-in made in the last few minutes.
    // Otherwise the person is asked for their password or an emailed code first. The database
    // applies the same rule to anyone who skips this page.
    const { data: recent } = await supabase.rpc("signed_in_recently");
    if (recent !== true) redirect(`/settings/sign-in/confirm?add=${provider}`);
  }
  const { data, error } = linking ? await supabase.auth.linkIdentity({ provider: id, options }) : await supabase.auth.signInWithOAuth({ provider: id, options });
  if (error || !data.url) {
    logEvent("provider_sign_in_start_failed", { provider, linking, status: error?.status ?? null, code: error?.code ?? null });
    redirect(linking ? "/settings/sign-in?error=link" : `/sign-in?error=${provider}`);
  }
  (await cookies()).set(START_COOKIE, linking ? `${provider}:link` : provider, { ...authCookieOptions, maxAge: 600 });
  redirect(data.url);
}
