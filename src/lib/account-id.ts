import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// The signed-in account's id, from the verified sign-in claims. Empty when nobody is signed in.
// Asked once per request, however many components ask.
export const accountId = cache(async (): Promise<string> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  return typeof id === "string" ? id : "";
});
