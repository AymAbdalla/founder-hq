"use client";

import { useFormStatus } from "react-dom";

// Off while a reset is running, so a second tap cannot start a second reset on top of the first.
export function DemoResetButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-small" disabled={pending}>
      {pending ? "Resetting…" : "Reset demo"}
    </button>
  );
}
