import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AgentConnectForm } from "@/components/agent-key-forms";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { requireSignedIn } from "@/components/signed-in";
import { listConnections, signedInRecently } from "@/lib/agents/connections";
import { CONNECTION_LIMIT } from "@/lib/agents/levels";
import { isDemoAccount } from "@/lib/demo/account";

export const metadata = { title: "Connect an agent · Founder HQ" };

// Plan slice 39a: making a connection. Asked for only right after the person has shown it is
// them, because the result is a key to the account's tasks.
export default async function ConnectAgentPage() {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  if (await isDemoAccount()) redirect("/settings/agents");
  if ((await listConnections()).connections.length >= CONNECTION_LIMIT) redirect("/settings/agents");
  if (!(await signedInRecently())) redirect("/settings/sign-in/confirm?for=agent-new");

  return (
    <AppFrame current="/settings">
      <nav className="crumbs" aria-label="Breadcrumb">
        <AppLink href="/settings">Settings</AppLink> / <AppLink href="/settings/agents">Agents</AppLink> / <span>Connect an agent</span>
      </nav>
      <div className="page-head">
        <h1>Connect an agent</h1>
      </div>
      <p className="lede">HQ makes a key for the tool. The key works for this account&apos;s tasks only, ends by itself after 90 days, and stops at once when you disconnect it.</p>
      <AgentConnectForm />
    </AppFrame>
  );
}
