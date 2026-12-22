"use server";

import { redirect } from "next/navigation";
import { logEvent } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { currentToday } from "@/lib/time-zone";
import { resetDemoData } from "./data";

// "Reset demo": brings the sample back exactly. It runs as the signed-in account, so it can only
// touch that account's own rows, and it refuses unless the verified sign-in says this is a demo
// account. Nothing the browser sends decides that.
export async function resetDemoAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.is_anonymous !== true) {
    logEvent("demo_reset_refused", { signed_in: Boolean(data?.claims) });
    redirect("/");
  }
  if (!(await resetDemoData(supabase, await currentToday()))) {
    logEvent("demo_reset_incomplete");
  }
  redirect("/");
}
