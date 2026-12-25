"use client";

import { signOut } from "@/app/actions";
import { leaveFocus } from "@/lib/focus/store";

// A button that signs out. Before the request leaves, the focus timer kept in this browser is
// cleared, with its task's title; minutes already worked wait to be saved at the next sign-in.
export function SignOutForm({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <form action={signOut} onSubmit={() => leaveFocus()}>
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
