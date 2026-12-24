import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { requireSignedIn } from "@/components/signed-in";
import { isDemoAccount } from "@/lib/demo/account";
import { enabledProviders, isProvider, PROVIDER_LABEL } from "@/lib/supabase/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ConfirmForm } from "./confirm-form";

export const metadata = { title: "Confirm it's you · Founder HQ" };

// The step before adding a sign-in method when the sign-in is more than a few minutes old:
// the current password, or a code emailed to the account's address.
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const { add } = await searchParams;
  // A demo account has no sign-in methods to add: back to Settings with the usual message.
  if (await isDemoAccount()) redirect("/settings/sign-in?error=link");
  if (!isProvider(add) || !(await enabledProviders())[add]) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: hasPassword } = await supabase.rpc("has_password");
  const label = PROVIDER_LABEL[add];

  return (
    <AppFrame current="/settings">
      <nav className="crumbs" aria-label="Breadcrumb">
        <AppLink href="/settings">Settings</AppLink> / <AppLink href="/settings/sign-in">Sign-in methods</AppLink> / <span>Confirm it&apos;s you</span>
      </nav>
      <div className="page-head">
        <h1>Confirm it&apos;s you</h1>
      </div>
      <p className="lede">Adding {label} gives one more way into this account, so first show that it&apos;s you.</p>
      <ConfirmForm provider={add} label={label} hasPassword={hasPassword === true} />
    </AppFrame>
  );
}
