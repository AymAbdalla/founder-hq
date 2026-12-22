import { connection } from "next/server";
import { PlaceholderView, requireSignedIn } from "@/components/signed-in";

export const metadata = { title: "GitHub pull requests · Founder HQ" };

export default async function Page() {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  return (
    <PlaceholderView current="/settings" title="GitHub pull requests">
      Ticking items from merged pull requests arrives with step 30.
    </PlaceholderView>
  );
}
