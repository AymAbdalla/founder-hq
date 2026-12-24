import { redirect } from "next/navigation";
import { logEvent } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signInStateFrom } from "@/lib/supabase/sign-in-state";
import { AppFrame } from "./app-frame";

// Sends a signed-out visitor to sign-in. Callers run `await connection()` first, so the
// page renders per request and gets its own content-policy nonce (security rule S1).
//
// This asks the sign-in service, on every page, whether the sign-in is still open. Reading the
// cookie alone is not enough: it stays valid for up to an hour after the sign-in was ended, for
// example by a password reset made because someone else got in.
//
// The service gets a few seconds to answer. If it fails or takes longer, the visitor is not let
// through and is not treated as signed out either: a page says sign-in is unavailable, and the
// cookie is kept, so they are back in when the service is.
export async function requireSignedIn(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const state = await signInStateFrom(supabase.auth.getUser());
  if (state === "unavailable") {
    logEvent("sign_in_check_unavailable", {});
    redirect("/unavailable");
  }
  if (state === "out") redirect("/sign-in");
}

// A view that is not built yet: its title, in the frame, and the plan step that brings it.
export function PlaceholderView({ current, title, children }: { current: string; title: string; children: React.ReactNode }) {
  return (
    <AppFrame current={current}>
      <div className="page-head">
        <h1>{title}</h1>
      </div>
      <p className="lede">{children}</p>
    </AppFrame>
  );
}
