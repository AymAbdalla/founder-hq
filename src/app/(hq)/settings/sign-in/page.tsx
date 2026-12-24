import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { requireSignedIn } from "@/components/signed-in";
import { enabledProviders, PROVIDER_LABEL, PROVIDERS, providerId, standInMode } from "@/lib/supabase/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { removeProvider } from "./actions";
import { PasswordRow } from "./password-row";

export const metadata = { title: "Sign-in methods · Founder HQ" };

// Fixed messages only: nothing from the address bar is shown on the page.
const ERRORS: Record<string, string> = {
  last: "That is your only way to sign in. Add another one first.",
  link: "That sign-in method couldn't be added. Try again.",
  taken: "That account is already the sign-in for another HQ account, so it can't be added here.",
  remove: "That sign-in method couldn't be removed. Try again.",
  address: "That sign-in method can't be removed: this account's email address comes from it, and no other method here has a verified address to take its place. Add one that does, then remove it.",
  password: "You're signed in, but the password wasn't saved. Set it here.",
};

// Spec P2: the ways this account can sign in. Each can be added here; the last one can't be removed.
export default async function SignInMethodsPage({ searchParams }: { searchParams: Promise<{ error?: string; added?: string }> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const { error } = await searchParams;
  const message = error && Object.hasOwn(ERRORS, error) ? ERRORS[error] : undefined;

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const isDemo = claims?.claims?.is_anonymous === true;
  const [{ data: ids }, { data: hasPassword }, on] = await Promise.all([supabase.auth.getUserIdentities(), supabase.rpc("has_password"), enabledProviders()]);
  const identities = ids?.identities ?? [];
  const email = identities.find((i) => i.provider === "email");
  const address = (id: (typeof identities)[number] | undefined) => (typeof id?.identity_data?.email === "string" ? id.identity_data.email : "");
  const standIns = standInMode();

  return (
    <AppFrame current="/settings">
      <nav className="crumbs" aria-label="Breadcrumb">
        <AppLink href="/settings">Settings</AppLink> / <span>Sign-in methods</span>
      </nav>
      <div className="page-head">
        <h1>Sign-in methods</h1>
      </div>
      <p className="lede">The ways you can get into this account. Add a second one so you are never locked out. The last one can&apos;t be removed.</p>
      {message && <p role="alert" className="alert">{message}</p>}
      {isDemo ? (
        <p className="lede">The demo is a throwaway account with no sign-in methods. Sign out and create an account to keep your work.</p>
      ) : (
        <ul className="methods">
          <li>
            <h2>Emailed code</h2>
            {email ? (
              <p className="method-state"><b>On</b> · {address(email)}</p>
            ) : (
              <p className="method-state"><b>Not added</b> · To add it, sign out and choose &quot;Email me a sign-in code&quot; with this account&apos;s email address.</p>
            )}
          </li>
          <li>
            <h2>Password</h2>
            <p className="method-state">{hasPassword === true ? <b>On</b> : <b>Not added</b>}</p>
            <PasswordRow has={hasPassword === true} />
          </li>
          {PROVIDERS.map((p) => {
            const identity = identities.find((i) => i.provider === providerId(p, standIns));
            const label = PROVIDER_LABEL[p];
            return (
              <li key={p}>
                <h2>{label}</h2>
                {identity ? (
                  <>
                    <p className="method-state"><b>On</b>{address(identity) && ` · ${address(identity)}`}</p>
                    <form action={removeProvider} className="method-action">
                      <input type="hidden" name="provider" value={p} />
                      <button type="submit" className="btn btn-small btn-quiet-danger">Remove {label}</button>
                    </form>
                  </>
                ) : (
                  <>
                    <p className="method-state"><b>Not added</b>{!on[p] && " · Not set up on this copy of HQ."}</p>
                    {/* A plain link, not a prefetching one: following it starts a sign-in at the provider. */}
                    {on[p] && <a className="btn btn-small method-action" href={`/auth/${p}?link=1`}>Add {label}</a>}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </AppFrame>
  );
}
