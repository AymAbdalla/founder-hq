"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { normalizeCode } from "@/lib/auth/email";
import { checkSignInLimit } from "@/lib/auth/limits";
import { checkPassword } from "@/lib/auth/password";
import { logEvent } from "@/lib/log";
import { isProvider, providerId, standInMode } from "@/lib/supabase/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// `at` is when the server answered, so the page can tell a code asked for after the last save
// from one asked for before it.
export type PasswordSaveState = { message: string; saved: boolean; at: number; codeSentTo: string };

const DEMO = "The demo account has no sign-in methods.";

// The signed-in account's own email address, read from the sign-in service. Never from the form.
async function ownEmail(): Promise<{ email: string; demo: boolean }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/sign-in");
  return { email: data.user.email ?? "", demo: data.user.is_anonymous === true };
}

// Emails a code to the account's own address. Being signed in is not enough to set a password:
// a browser left open, or a copied sign-in, could otherwise lock the owner out.
export async function sendPasswordCode(prev: PasswordSaveState): Promise<PasswordSaveState> {
  const fail = (message: string): PasswordSaveState => ({ ...prev, message, saved: false, at: Date.now() });
  const { email, demo } = await ownEmail();
  if (demo) return fail(DEMO);
  if (!email) return fail("This account has no email address to send a code to.");
  const limited = await checkSignInLimit("email_sent", email);
  if (limited) return fail(limited);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) {
    logEvent("sign_in_email_failed", { status: error.status ?? null, code: error.code ?? null });
    return fail("We could not send the email. Wait a minute and try again.");
  }
  return { message: "", saved: false, at: Date.now(), codeSentTo: email };
}

// What the person typed to prove who they are: the current password, or an emailed code.
type Proof = { code: string } | { current: string };

function readProof(form: FormData): Proof | string {
  if (form.has("code")) {
    const code = normalizeCode(form.get("code"));
    return code ? { code } : "Enter the 6 digits from the email.";
  }
  const current = form.get("current");
  return typeof current === "string" && current.length > 0 ? { current } : "Enter your current password.";
}

// Checks the proof with the sign-in service, for the account's own address. A proof that holds
// is a fresh sign-in in this browser. Returns null, or the message to show.
async function prove(email: string, proof: Proof): Promise<string | null> {
  const withCode = "code" in proof;
  const limited = await checkSignInLimit("code_attempt", email, withCode ? "code" : "password");
  if (limited) return limited;
  const supabase = await createSupabaseServerClient();
  const { error } = withCode
    ? await supabase.auth.verifyOtp({ email, token: proof.code, type: "email" })
    : await supabase.auth.signInWithPassword({ email, password: proof.current });
  if (!error) return null;
  return withCode ? "That code is wrong or has expired. Check the email, or ask for a new code." : "That isn't your current password.";
}

export type ConfirmState = { message: string; confirmed: boolean };

// The step before adding a sign-in method when the sign-in isn't fresh: the same proof as for
// a password. After it, "Continue to <provider>" starts the adding.
export async function confirmItsYou(_prev: ConfirmState, form: FormData): Promise<ConfirmState> {
  const { email, demo } = await ownEmail();
  if (demo) return { message: DEMO, confirmed: false };
  if (!email) return { message: "This account has no email address to send a code to.", confirmed: false };
  const typed = readProof(form);
  if (typeof typed === "string") return { message: typed, confirmed: false };
  const refused = await prove(email, typed);
  return refused ? { message: refused, confirmed: false } : { message: "", confirmed: true };
}

// Adds a password to the signed-in account, or replaces it. The person first proves who they
// are, with the current password or a code just emailed to the account's address. That proof is
// a fresh sign-in in this browser, and every other sign-in to the account ends once the
// password is saved. Same password rules as everywhere: 10 characters or more, and not one
// known from a data leak.
export async function savePassword(prev: PasswordSaveState, form: FormData): Promise<PasswordSaveState> {
  const fail = (message: string): PasswordSaveState => ({ ...prev, message, saved: false, at: Date.now() });
  const { email, demo } = await ownEmail();
  if (demo) return fail(DEMO);
  if (!email) return fail("This account has no email address to send a code to.");

  const typed = readProof(form);
  if (typeof typed === "string") return fail(typed);

  // The new password is checked before the proof is used, so a refused password doesn't spend the code.
  const password = form.get("password");
  const problem = await checkPassword(password, fetch, () => logEvent("password_leak_check_unavailable", {}));
  if (problem) return fail(problem);

  const refused = await prove(email, typed);
  if (refused) return fail(refused);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: password as string });
  if (error) {
    logEvent("password_save_failed", { status: error.status ?? null, code: error.code ?? null });
    return fail(error.code === "same_password" ? "That is already your password." : "The password could not be saved. Try again in a moment.");
  }
  await supabase.rpc("note_password_set");
  await supabase.auth.signOut({ scope: "others" });
  refresh();
  return { message: "Password saved.", saved: true, at: Date.now(), codeSentTo: "" };
}

// Removes a provider from the account. Refused when it is the only way in (the check runs here
// and Supabase refuses it again on its side), and when it is the only method that uses the
// account's email address and no other method has a verified address to take its place.
export async function removeProvider(form: FormData): Promise<void> {
  const provider = form.get("provider");
  if (!isProvider(provider)) redirect("/settings/sign-in?error=remove");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error || !data) redirect("/settings/sign-in?error=remove");
  const identity = data.identities.find((i) => i.provider === providerId(provider, standInMode()));
  if (!identity) redirect("/settings/sign-in");
  if (data.identities.length < 2) redirect("/settings/sign-in?error=last");
  // When the only method that uses the account's email address is removed, the account moves
  // to the address of a method it still has. The database allows that only for an address a
  // provider has verified; with none, the removal is refused here, in words.
  const { email } = await ownEmail();
  type Identity = (typeof data.identities)[number];
  const carries = (i: Identity) => typeof i.identity_data?.email === "string" && i.identity_data.email.toLowerCase() === email.toLowerCase();
  const verified = (i: Identity) => i.provider !== "email" && i.identity_data?.email_verified === true;
  const others = data.identities.filter((i) => i !== identity);
  if (carries(identity) && !others.some(carries) && !others.some(verified)) redirect("/settings/sign-in?error=address");
  const { error: failed } = await supabase.auth.unlinkIdentity(identity);
  if (failed) {
    logEvent("sign_in_method_remove_failed", { provider, status: failed.status ?? null, code: failed.code ?? null });
    redirect(failed.code === "single_identity_not_deletable" ? "/settings/sign-in?error=last" : "/settings/sign-in?error=remove");
  }
  redirect("/settings/sign-in?removed=" + provider);
}
