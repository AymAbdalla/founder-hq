import { connection } from "next/server";
import { PlaceholderView, requireSignedIn } from "@/components/signed-in";

export const metadata = { title: "Calendar · Founder HQ" };

export default async function Page() {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  return (
    <PlaceholderView current="/calendar" title="Calendar">
      The calendar arrives with step 28.
    </PlaceholderView>
  );
}
