"use client";

import { useActionState, useState } from "react";
import { PASSWORD_MIN } from "@/lib/auth/password-rules";
import { savePassword, sendPasswordCode, type PasswordSaveState } from "./actions";

const start: PasswordSaveState = { message: "", saved: false, at: 0, codeSentTo: "" };
type Action = (form: FormData) => void;

// Setting a password asks who you are first: the current password, or a code emailed to the
// account's address. An account with no password yet can only use the code.
export function PasswordRow({ has }: { has: boolean }) {
  const [sent, send, sending] = useActionState(sendPasswordCode, start);
  const [state, save, saving] = useActionState(savePassword, start);
  // A code asked for since the last save is waiting to be used.
  const waitingFor = sent.codeSentTo && !(state.saved && state.at > sent.at) ? sent.codeSentTo : "";
  const problem = state.saved ? "" : state.message;

  if (waitingFor) return <CodeForm key={sent.at} sentTo={waitingFor} save={save} saving={saving} problem={problem} />;
  return (
    <>
      {has ? (
        <CurrentForm key={state.saved ? state.at : 0} save={save} saving={saving} send={send} sending={sending} problem={problem || sent.message} />
      ) : (
        <form action={send} className="method-password">
          <p className="method-state">To add a password, first confirm it&apos;s you with a code sent to your email address.</p>
          <button type="submit" className="btn" disabled={sending}>Email me a code</button>
          {sent.message && <p role="alert" className="alert">{sent.message}</p>}
        </form>
      )}
      {state.saved && <p role="status" className="status method-saved">{state.message}</p>}
    </>
  );
}

// The inputs are kept in the page's memory so a refused try doesn't wipe what was typed.
function CodeForm({ sentTo, save, saving, problem }: { sentTo: string; save: Action; saving: boolean; problem: string }) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form action={save} className="method-password">
      <p className="method-state">We sent a code to {sentTo}. Enter it with your new password.</p>
      <div className="field">
        <label htmlFor="password-code">6-digit code</label>
        <input id="password-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" required value={code} onChange={(e) => setCode(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="new-password">New password</label>
        <input id="new-password" name="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <button type="submit" className="btn" disabled={saving}>Save password</button>
      {problem ? <p role="alert" className="alert">{problem}</p> : <p className="method-state">At least {PASSWORD_MIN} characters.</p>}
    </form>
  );
}

function CurrentForm({ save, saving, send, sending, problem }: { save: Action; saving: boolean; send: Action; sending: boolean; problem: string }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form action={save} className="method-password">
      <div className="field">
        <label htmlFor="current-password">Current password</label>
        <input id="current-password" name="current" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="new-password">New password</label>
        <input id="new-password" name="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <button type="submit" className="btn" disabled={saving || sending}>Save password</button>
      <button type="submit" formAction={send} formNoValidate className="btn" disabled={saving || sending}>Forgot it? Email me a code</button>
      {problem && <p role="alert" className="alert">{problem}</p>}
    </form>
  );
}
