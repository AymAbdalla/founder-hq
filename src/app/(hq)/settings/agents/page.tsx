import { connection } from "next/server";
import { PlaceholderView, requireSignedIn } from "@/components/signed-in";

export const metadata = { title: "Agents · Founder HQ" };

export default async function AgentsSettingsPage() {
  await connection();
  await requireSignedIn();
  return (
    <PlaceholderView current="/settings" title="Agents">
      Connecting an agent arrives with the next step of the plan.
    </PlaceholderView>
  );
}
