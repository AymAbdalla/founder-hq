"use server";

import { redirect } from "next/navigation";
import { normalizeCode, normalizeEmail } from "@/lib/auth/email";
import { checkSignInLimit } from "@/lib/auth/limits";
import { checkPassword } from "@/lib/auth/password";
import { logEvent } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Email and password (spec P2).
//
// Creating an account never saves a password for an address nobody has proved they own. The
// steps are: check the password, email a code, and only when the code comes back sign the
// person in and save the password. So signing up with someone else's address does nothing to
// their account, and a password can never sit waiting on an unverified address.
// A reset works the same way, which is why both end in `finish`.
export type PasswordState = { step: "form" | "code"; email: string; message: string; note?: string };

const NO_MATCH = "That email and password don't match.";
const unchecked = () => logEvent("password_leak_check_unavailable", {});

export async function signInWithPassword(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const email = normalizeEmail(form.get("email"));
  const password = form.get("password");
  if (!email) return { step: "form", email: "", message: "Enter a valid email address." };
  if (typeof password !== "string" || password.length === 0) return { step: "form", email, message: "Enter your password." };

  // The same limit as code tries: five per address per 15 minutes.
  const limited = await checkSignInLimit("code_attempt", email, "password");
  if (limited) return { step: "form", email, message: limited };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  // One message for a wrong password and for no such account.
  if (error) return { step: "form", email, message: NO_MATCH };
  redirect("/");
}

// Step 1 of creating an account, and of a reset: check the password, then email a code.
async function sendCode(email: string, create: boolean): Promise<string | null> {
  const limited = await checkSignInLimit("email_sent", email);
  if (limited) return limited;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: create } });
  // A reset for an address with no account is refused by the sign-in service. The page says
  // the same thing either way, so it never tells anyone which addresses have accounts.
  if (error && create) {
    logEvent("sign_in_email_failed", { status: error.status ?? null, code: error.code ?? null });
    return "We could not send the email. Wait a minute and try again.";
  }
  return null;
}

export async function startAccount(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const email = normalizeEmail(form.get("email"));
  if (!email) return { step: "form", email: "", message: "Enter a valid email address." };
  const problem = await checkPassword(form.get("password"), fetch, unchecked);
  if (problem) return { step: "form", email, message: problem };
  const failed = await sendCode(email, true);
  if (failed) return { step: "form", email, message: failed };
  return { step: "code", email, message: "" };
}

export async function startReset(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const email = normalizeEmail(form.get("email"));
  if (!email) return { step: "form", email: "", message: "Enter a valid email address." };
  const failed = await sendCode(email, false);
  if (failed) return { step: "form", email, message: failed };
  return { step: "code", email, message: "", note: "If that address has an account, we sent it a code." };
}

// Step 2: the code proves the address, then the password is saved on that account.
export async function finish(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const email = normalizeEmail(form.get("email"));
  if (!email) return { step: "form", email: "", message: "Start again with your email address." };
  const back = (message: string): PasswordState => ({ step: "code", email, message, note: _prev.note });
  const code = normalizeCode(form.get("code"));
  if (!code) return back("Enter the 6 digits from the email.");
  // The password is checked before the code is used, so a refused password doesn't spend the code.
  const password = form.get("password");
  const problem = await checkPassword(password, fetch, unchecked);
  if (problem) return back(problem);

  const limited = await checkSignInLimit("code_attempt", email);
  if (limited) return back(limited);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) return back("That code is wrong or has expired. Check the email, or start again for a new code.");
  const { error: saveError } = await supabase.auth.updateUser({ password: password as string });
  if (saveError) {
    // Signed in, but the password was not saved (the sign-in service refused it). Settings can retry.
    logEvent("password_save_failed", { status: saveError.status ?? null, code: saveError.code ?? null });
    redirect("/settings/sign-in?error=password");
  }
  await supabase.rpc("note_password_set");
  // Every other sign-in to this account ends now: a reset is what someone does when they
  // think another person got in.
  await supabase.auth.signOut({ scope: "others" });
  redirect("/");
}
