"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isTimeZone, todayIn } from "@/lib/dates";
import { seedDemo } from "@/lib/demo/data";
import { logEvent } from "@/lib/log";
import { allowDemoStart } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { currentTimeZone, TIME_ZONE_COOKIE } from "@/lib/time-zone";

// "Try the demo": opens a throwaway account for this visitor (a Supabase anonymous sign-in,
// set up as an ordinary cookie session) and fills it with invented sample data, as that account.
// It changes data, so it is a form, not a link. Failures go back to the sign-in page with a
// fixed code that the page turns into a fixed message.
export async function startDemo(form: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();

  // Someone already signed in (real or demo) keeps their session: this never replaces it.
  const { data: current } = await supabase.auth.getClaims();
  if (current?.claims) redirect("/");

  const cap = await allowDemoStart();
  if (cap.failed) {
    logEvent("demo_start_failed", { step: "cap" });
    redirect("/sign-in?error=demo-off");
  }
  if (cap.answer !== "ok") redirect("/sign-in?error=demo-busy");

  const { error } = await supabase.auth.signInAnonymously();
  if (error) {
    logEvent("demo_start_failed", { step: "sign_in", status: error.status ?? null, code: error.code ?? null });
    redirect(error.code === "over_request_rate_limit" || error.code === "over_email_send_rate_limit" ? "/sign-in?error=demo-busy" : "/sign-in?error=demo-off");
  }

  // The visitor's own calendar day decides what is overdue or due today. The browser reports its
  // zone with the form; a made-up value is harmless (it only moves the sample's dates).
  const sent = form.get("tz");
  const zone = isTimeZone(sent) ? sent : await currentTimeZone();
  (await cookies()).set(TIME_ZONE_COOKIE, zone, { path: "/", maxAge: 31_536_000, sameSite: "lax" });

  if (!(await seedDemo(supabase, todayIn(zone)))) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/sign-in?error=demo-off");
  }
  redirect("/");
}
