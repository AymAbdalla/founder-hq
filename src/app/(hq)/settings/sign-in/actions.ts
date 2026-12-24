"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { checkPassword } from "@/lib/auth/password";
import { logEvent } from "@/lib/log";
import { isProvider, providerId, standInMode } from "@/lib/supabase/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PasswordSaveState = { message: string; saved: boolean; attempt: number };

// Adds a password to the signed-in account, or replaces it. Same rules as everywhere:
// 10 characters or more, and not a password known from a data leak.
export async function savePassword(prev: PasswordSaveState, form: FormData): Promise<PasswordSaveState> {
  const fail = (message: string): PasswordSaveState => ({ message, saved: false, attempt: prev.attempt + 1 });
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/sign-in");
  if (data.claims.is_anonymous === true) return fail("The demo account has no sign-in methods.");
  const password = form.get("password");
  const problem = await checkPassword(password, fetch, () => logEvent("password_leak_check_unavailable", {}));
  if (problem) return fail(problem);
  const { error } = await supabase.auth.updateUser({ password: password as string });
  if (error) {
    logEvent("password_save_failed", { status: error.status ?? null, code: error.code ?? null });
    return fail(error.code === "same_password" ? "That is already your password." : "The password could not be saved. Try again in a moment.");
  }
  await supabase.rpc("note_password_set");
  refresh();
  return { message: "Password saved.", saved: true, attempt: prev.attempt + 1 };
}

// Removes a provider from the account. Refused when it is the only way in: the check runs here
// and Supabase refuses it again on its side.
export async function removeProvider(form: FormData): Promise<void> {
  const provider = form.get("provider");
  if (!isProvider(provider)) redirect("/settings/sign-in?error=remove");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error || !data) redirect("/settings/sign-in?error=remove");
  const identity = data.identities.find((i) => i.provider === providerId(provider, standInMode()));
  if (!identity) redirect("/settings/sign-in");
  if (data.identities.length < 2) redirect("/settings/sign-in?error=last");
  const { error: failed } = await supabase.auth.unlinkIdentity(identity);
  if (failed) {
    logEvent("sign_in_method_remove_failed", { provider, status: failed.status ?? null, code: failed.code ?? null });
    redirect(failed.code === "single_identity_not_deletable" ? "/settings/sign-in?error=last" : "/settings/sign-in?error=remove");
  }
  redirect("/settings/sign-in?removed=" + provider);
}
