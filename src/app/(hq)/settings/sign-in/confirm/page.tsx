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
// Also the step before making or replacing an agent's connection key, or raising its level
// (`for`): where to go afterwards comes from this fixed list, never from the address itself.
const AGENT_STEPS: Record<string, { href: string; label: string; why: string }> = {
  "agent-new": { href: "/settings/agents/new", label: "Continue to connect an agent", why: "Connecting an agent gives a tool a key to this account's tasks, so first show that it's you." },
  agents: { href: "/settings/agents", label: "Back to Agents", why: "Changing what an agent may do, or giving it a new key, needs you to show that it's you first." },
};

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ add?: string; for?: string }> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const { add, for: purpose } = await searchParams;
  const step = purpose && Object.hasOwn(AGENT_STEPS, purpose) ? AGENT_STEPS[purpose] : null;
  // A demo account has no sign-in methods to add: back to Settings with the usual message.
  if (await isDemoAccount()) redirect(step ? "/settings/agents" : "/settings/sign-in?error=link");
  if (!step && (!isProvider(add) || !(await enabledProviders())[add])) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: hasPassword } = await supabase.rpc("has_password");
  const provider = !step && isProvider(add) ? add : null;

  return (
    <AppFrame current="/settings">
      <nav className="crumbs" aria-label="Breadcrumb">
        <AppLink href="/settings">Settings</AppLink> / {step ? <AppLink href="/settings/agents">Agents</AppLink> : <AppLink href="/settings/sign-in">Sign-in methods</AppLink>} / <span>Confirm it&apos;s you</span>
      </nav>
      <div className="page-head">
        <h1>Confirm it&apos;s you</h1>
      </div>
      <p className="lede">{step ? step.why : `Adding ${provider ? PROVIDER_LABEL[provider] : ""} gives one more way into this account, so first show that it's you.`}</p>
      <ConfirmForm
        continueHref={step ? step.href : `/auth/${provider}?link=1`}
        continueLabel={step ? step.label : `Continue to ${provider ? PROVIDER_LABEL[provider] : ""}`}
        hasPassword={hasPassword === true}
      />
    </AppFrame>
  );
}
