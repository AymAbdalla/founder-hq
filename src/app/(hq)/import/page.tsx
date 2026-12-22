import { connection } from "next/server";
import { PlaceholderView, requireSignedIn } from "@/components/signed-in";

export const metadata = { title: "Import a plan · Founder HQ" };

export default async function Page() {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  return (
    <PlaceholderView current="/import" title="Import a plan">
      Plan import arrives with step 29.
    </PlaceholderView>
  );
}
