"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { PASSWORD_MIN } from "@/lib/auth/password-rules";
import { finish, signInWithPassword, startAccount, type PasswordState } from "./actions";

const start: PasswordState = { step: "form", email: "", message: "" };

// One form, two buttons: "Sign in" for an account that has a password, "Create an account" for
// a new one. Creating emails a code first; the password is saved only when the code comes back.
// The password is kept in this page's memory between the two steps and nowhere else.
export function PasswordForm() {
  const [signInState, signIn, signingIn] = useActionState(signInWithPassword, start);
  const [createState, create, creating] = useActionState(startAccount, start);
  const [finishState, done, finishing] = useActionState(finish, start);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");

  if (createState.step === "code") {
    return (
      <form action={done}>
        <p>We sent a code to {createState.email}. Enter it to finish. Your password is saved only after that.</p>
        <input type="hidden" name="email" value={createState.email} />
        <input type="hidden" name="password" value={password} />
        <label htmlFor="code">6-digit code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" required value={code} onChange={(e) => setCode(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={finishing}>Finish creating my account</button>
        {finishState.message && <p role="alert" className="alert">{finishState.message}</p>}
      </form>
    );
  }

  const message = signInState.message || createState.message;
  return (
    <form action={signIn}>
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <p className="hint">New accounts: at least {PASSWORD_MIN} characters.</p>
      <div className="btn-row">
        <button type="submit" className="btn btn-primary" disabled={signingIn || creating}>Sign in</button>
        <button type="submit" formAction={create} className="btn" disabled={signingIn || creating}>Create an account</button>
      </div>
      {message && <p role="alert" className="alert">{message}</p>}
      <p className="auth-alt">
        <Link className="quiet-link" href="/sign-in/reset" prefetch={false}>Forgot your password?</Link>
      </p>
    </form>
  );
}
