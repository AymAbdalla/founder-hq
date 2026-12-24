import Link from "next/link";
import { connection } from "next/server";
import { ClaudeButton } from "@/components/claude-button";
import { Brand } from "@/components/icons";
import { enabledProviders } from "@/lib/supabase/providers";
import { startDemo } from "./demo-actions";
import { DemoTimeZone } from "./demo-time-zone";
import { SignInForm } from "./sign-in-form";

export const metadata = { title: "Sign in · Founder HQ" };

// Fixed messages only: nothing from the address bar is shown on the page.
const again = "Try again, or sign in with an emailed code.";
const unverified = (name: string, where: string) => `${name} says that email address isn't verified yet. Verify it ${where}, then try again, or sign in with an emailed code.`;
const off = (name: string) => `${name} sign-in isn't set up on this copy of HQ yet. Sign in with an emailed code instead.`;
const ERRORS: Record<string, string> = {
  github: `GitHub sign-in didn't finish. ${again}`,
  "github-off": off("GitHub"),
  "github-email": unverified("GitHub", "on GitHub"),
  claude: `Claude sign-in didn't finish. ${again}`,
  "claude-off": off("Claude"),
  "claude-email": unverified("Claude", "there"),
  google: `Google sign-in didn't finish. ${again}`,
  "google-off": off("Google"),
  "google-email": unverified("Google", "there"),
  "demo-off": "The demo isn't available right now.",
  "demo-busy": "The demo is busy. Try again in a few minutes.",
};

// One page for signing up and signing in (spec P2): the first sign-in makes the account.
// Order: GitHub, Claude, Google, an emailed code, a password, then the demo. A provider that
// is switched off on this copy of HQ gets no button.
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  const { error } = await searchParams;
  const message = error && Object.hasOwn(ERRORS, error) ? ERRORS[error] : undefined;
  const on = await enabledProviders();
  const any = on.github || on.claude || on.google;
  return (
    <main className="auth">
      <Brand />
      <h1>Sign in to Founder HQ</h1>
      <p>New here? Any of these also creates your account.</p>
      {message && <p role="alert" className="alert">{message}</p>}
      {any && (
        <>
          {/* Plain links, not Next's prefetching Link: following one starts a sign-in, and these
              addresses are route handlers, not pages. */}
          {/* eslint-disable @next/next/no-html-link-for-pages */}
          <div className="auth-providers">
            {on.github && <a className="btn" href="/auth/github">Continue with GitHub</a>}
            {on.claude && <ClaudeButton href="/auth/claude">Continue with Claude</ClaudeButton>}
            {on.google && <a className="btn" href="/auth/google">Continue with Google</a>}
          </div>
          {/* eslint-enable @next/next/no-html-link-for-pages */}
          <p className="auth-or">or</p>
        </>
      )}
      <p>No password needed: we email you a 6-digit code and a link; use either one.</p>
      <SignInForm />
      <p className="auth-alt">
        <Link className="quiet-link" href="/sign-in/password" prefetch={false}>Use a password instead</Link>
      </p>
      <section className="demo-offer" aria-labelledby="demo-heading">
        <h2 id="demo-heading">Just looking?</h2>
        <p>Open a demo with made-up sample data. It is a separate throwaway account and can&apos;t reach anyone&apos;s real one.</p>
        <form action={startDemo}>
          <DemoTimeZone />
          <button type="submit" className="btn">Try the demo</button>
        </form>
      </section>
    </main>
  );
}
