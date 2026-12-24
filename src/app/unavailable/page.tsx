import { connection } from "next/server";
import { Brand } from "@/components/icons";

export const metadata = { title: "Sign-in is unavailable · Founder HQ" };

// Shown when the sign-in service fails or doesn't answer in time, so a signed-in visitor is not
// dropped on the sign-in page with no reason. Nothing here needs a sign-in.
export default async function UnavailablePage() {
  // Render per request so the page gets its own CSP nonce (security rule S1).
  await connection();
  return (
    <main className="auth">
      <Brand />
      <h1>Sign-in is unavailable right now</h1>
      <p role="status">Founder HQ couldn&apos;t check your sign-in, so it can&apos;t show your pages yet. You have not been signed out and nothing is lost.</p>
      <p>Wait a moment, then try again.</p>
      {/* A plain link, so it is a fresh request and not a page kept in the browser. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="btn btn-primary" href="/">Try again</a>
    </main>
  );
}
