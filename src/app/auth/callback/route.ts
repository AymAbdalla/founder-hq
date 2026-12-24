import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { logEvent } from "@/lib/log";
import { isProvider, type Provider } from "@/lib/supabase/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// A provider sign-in returns here through Supabase with a one-time code. The code only works
// together with the proof cookie set by /auth/<provider> in this same browser.
// Always lands on HQ's own pages: no "next" address is read from the link.
const START_COOKIE = "hq-auth-start";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const jar = await cookies();
  // Which button started this, and whether it adds a sign-in method to a signed-in account.
  const [name, mode] = (jar.get(START_COOKIE)?.value ?? "").split(":");
  const provider: Provider = isProvider(name) ? name : "github";
  const linking = mode === "link";
  jar.delete(START_COOKIE);

  const code = params.get("code");
  if (!code || params.has("error")) {
    // Supabase refuses a provider email that the provider has not verified (spec P2). Only
    // fixed codes are recognised; no text from the address is passed on.
    const errorCode = params.get("error_code");
    const unverified = errorCode === "provider_email_needs_verification";
    const taken = errorCode === "identity_already_exists";
    logEvent("provider_sign_in_failed", { provider, linking, reason: unverified ? "email_unverified" : taken ? "identity_taken" : params.has("error") ? "provider_error" : "no_code" });
    if (linking) redirect(taken ? "/settings/sign-in?error=taken" : "/settings/sign-in?error=link");
    redirect(unverified ? `/sign-in?error=${provider}-email` : `/sign-in?error=${provider}`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    logEvent("provider_sign_in_failed", { provider, linking, reason: "exchange", status: error.status ?? null, code: error.code ?? null });
    redirect(linking ? "/settings/sign-in?error=link" : `/sign-in?error=${provider}`);
  }
  redirect(linking ? `/settings/sign-in?added=${provider}` : "/");
}
