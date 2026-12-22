import { connection } from "next/server";
import { Brand } from "@/components/icons";
import { githubSignInEnabled } from "@/lib/supabase/providers";
import { startDemo } from "./demo-actions";
import { DemoTimeZone } from "./demo-time-zone";
import { SignInForm } from "./sign-in-form";

export const metadata = { title: "Sign in · Founder HQ" };

// Fixed messages only: nothing from the address bar is shown on the page.
const ERRORS: Record<string, string> = {
  github: "GitHub sign-in didn't finish. Try again, or sign in with an emailed code.",
  "github-off": "GitHub sign-in isn't set up on this copy of HQ yet. Sign in with an emailed code instead.",
  "github-email": "GitHub says that email address isn't verified yet. Verify it on GitHub, then try again, or sign in with an emailed code.",
  "demo-off": "The demo isn't available right now.",
  "demo-busy": "The demo is busy. Try again in a few minutes.",
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  const { error } = await searchParams;
  const message = error && Object.hasOwn(ERRORS, error) ? ERRORS[error] : undefined;
  const github = await githubSignInEnabled();
  return (
    <main className="auth">
      <Brand />
      <h1>Sign in to Founder HQ</h1>
      {message && <p role="alert" className="alert">{message}</p>}
      {github && (
        <>
          {/* A plain link, not a prefetching one: following it starts a sign-in. */}
          <p>
            <a className="btn" href="/auth/github">Continue with GitHub</a>
          </p>
          <p>Or, with no password: we email you a 6-digit code and a link; use either one.</p>
        </>
      )}
      {!github && <p>No password needed: we email you a 6-digit code and a link; use either one.</p>}
      <SignInForm />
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
