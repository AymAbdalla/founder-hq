"use client";

import { useActionState, useState } from "react";
import { finish, startReset, type PasswordState } from "../password/actions";

const start: PasswordState = { step: "form", email: "", message: "" };

// A forgotten password is reset by an emailed code: ask for the code, then enter it with the
// new password. Nothing here says whether the address has an account.
export function ResetForm() {
  const [sendState, send, sending] = useActionState(startReset, start);
  const [finishState, done, finishing] = useActionState(finish, start);
  // Kept in the page's memory so a refused password doesn't wipe the code already typed.
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");

  if (sendState.step !== "code") {
    return (
      <form action={send}>
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required defaultValue={sendState.email} />
        <button type="submit" className="btn btn-primary" disabled={sending}>Email me a reset code</button>
        {sendState.message && <p role="alert" className="alert">{sendState.message}</p>}
      </form>
    );
  }
  return (
    <form action={done}>
      <p role="status" className="status">{sendState.note}</p>
      <input type="hidden" name="email" value={sendState.email} />
      <label htmlFor="code">6-digit code</label>
      <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" required value={code} onChange={(e) => setCode(e.target.value)} />
      <label htmlFor="password">New password</label>
      <input id="password" name="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit" className="btn btn-primary" disabled={finishing}>Set new password</button>
      {finishState.message && <p role="alert" className="alert">{finishState.message}</p>}
    </form>
  );
}
