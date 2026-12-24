"use client";

import { useActionState } from "react";
import { PASSWORD_MIN } from "@/lib/auth/password-rules";
import { savePassword, type PasswordSaveState } from "./actions";

export function PasswordRow({ has }: { has: boolean }) {
  const [state, action, pending] = useActionState(savePassword, { message: "", saved: false, attempt: 0 } as PasswordSaveState);
  return (
    <form key={state.saved ? state.attempt : 0} action={action} className="method-password">
      <div className="field">
        <label htmlFor="new-password">New password</label>
        <input id="new-password" name="password" type="password" autoComplete="new-password" required />
      </div>
      <button type="submit" className="btn" disabled={pending}>Save password</button>
      {!state.message && <p className="method-state">{has ? "Replaces your current password." : `At least ${PASSWORD_MIN} characters.`}</p>}
      {state.message && (state.saved ? <p role="status" className="status">{state.message}</p> : <p role="alert" className="alert">{state.message}</p>)}
    </form>
  );
}
