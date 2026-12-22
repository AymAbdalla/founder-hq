import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Is the signed-in account a demo (throwaway) account? Read from the verified sign-in claims on
// the server: Supabase marks an anonymous user's sign-in with is_anonymous, and nothing the
// browser sends is looked at. Asked once per request, however many components ask.
export const isDemoAccount = cache(async (): Promise<boolean> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.is_anonymous === true;
});
