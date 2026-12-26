"use client";

import { useActionState, useState } from "react";
import { confirmItsYou, sendPasswordCode, type ConfirmState, type PasswordSaveState } from "../actions";

const noCode: PasswordSaveState = { message: "", saved: false, at: 0, codeSentTo: "" };
const start: ConfirmState = { message: "", confirmed: false };

// `continueHref` is where the person goes once they have shown it is them, and `continueLabel`
// is what that link says. Both are chosen by the page, from a fixed list, never from the address.
export function ConfirmForm({ continueHref, continueLabel, hasPassword }: { continueHref: string; continueLabel: string; hasPassword: boolean }) {
  const [sent, send, sending] = useActionState(sendPasswordCode, noCode);
  const [state, confirm, confirming] = useActionState(confirmItsYou, start);
  // Kept in the page's memory so a refused try doesn't wipe what was typed.
  const [code, setCode] = useState("");
  const [current, setCurrent] = useState("");

  if (state.confirmed) {
    return (
      <div className="confirm-you">
        <p role="status" className="status">Thanks, that&apos;s you. This lasts a few minutes.</p>
        {/* A plain link, not a prefetching one: following it starts a sign-in at the provider. */}
        <a className="btn btn-primary" href={continueHref}>{continueLabel}</a>
      </div>
    );
  }

  if (sent.codeSentTo) {
    return (
      <form action={confirm} className="confirm-you">
        <p className="method-state">We sent a code to {sent.codeSentTo}.</p>
        <div className="field">
          <label htmlFor="confirm-code">6-digit code</label>
          <input id="confirm-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" required value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={confirming}>Confirm</button>
        {state.message && <p role="alert" className="alert">{state.message}</p>}
      </form>
    );
  }

  if (!hasPassword) {
    return (
      <form action={send} className="confirm-you">
        <p className="method-state">We&apos;ll email a 6-digit code to this account&apos;s address.</p>
        <button type="submit" className="btn btn-primary" disabled={sending}>Email me a code</button>
        {sent.message && <p role="alert" className="alert">{sent.message}</p>}
      </form>
    );
  }

  return (
    <form action={confirm} className="confirm-you">
      <div className="field">
        <label htmlFor="confirm-current">Current password</label>
        <input id="confirm-current" name="current" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={confirming || sending}>Confirm</button>
      <button type="submit" formAction={send} formNoValidate className="btn" disabled={confirming || sending}>Forgot it? Email me a code</button>
      {(state.message || sent.message) && <p role="alert" className="alert">{state.message || sent.message}</p>}
    </form>
  );
}
