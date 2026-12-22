import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { GithubHookForm } from "@/components/github-hook-form";
import { requireSignedIn } from "@/components/signed-in";
import { HOOK_LIMIT } from "@/lib/github/hook-limits";
import { listDeliveries, listHooks, outcomeText } from "@/lib/github/hooks";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { currentTimeZone } from "@/lib/time-zone";
import { deleteHookAction } from "./actions";

export const metadata = { title: "GitHub pull requests · Founder HQ" };

const when = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone });

// Plan slice 30: tick an item by itself when its pull request merges. Everything from GitHub
// shown here (repository, title, name) is plain text.
export default async function GithubSettingsPage({ searchParams }: { searchParams: Promise<{ delete?: string; error?: string }> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const { delete: deleting, error } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const isDemo = claims?.claims?.is_anonymous === true;
  const timeZone = await currentTimeZone();
  const [{ hooks, failed: hooksFailed }, { rows, failed: rowsFailed }] = await Promise.all([listHooks(), listDeliveries()]);
  const toDelete = hooks.find((h) => h.id === deleting) ?? null;

  return (
    <AppFrame current="/settings">
      <nav className="crumbs" aria-label="Breadcrumb">
        <AppLink href="/settings">Settings</AppLink> / <span>GitHub pull requests</span>
      </nav>
      <div className="page-head">
        <h1>GitHub pull requests</h1>
      </div>

      <section className="gh-section" aria-labelledby="gh-how">
        <h2 id="gh-how" className="group-head">How it works</h2>
        <p className="lede">
          When a pull request is merged on GitHub, HQ can tick the item it was for. It does this only when the match is clear, and it logs
          every delivery below.
        </p>
        <p className="lede">
          There are two ways to match. First, the pull request names the item by its reference, such as <code>HQ-12</code>: either in
          its title, or in its description right after a closing word, as in <code>Closes HQ-12</code>. Every item shows its reference
          on its page, and naming several ticks all of them. Second, when it names no reference anywhere, its title is exactly the title
          of one open item, ignoring capital letters and extra spaces.
        </p>
        <p className="lede">If two items have that title, nothing matches, the description only mentions a reference, or the pull request reverts another one, nothing is ticked.</p>
      </section>

      {error === "delete" && (
        <p role="alert" className="alert">Couldn&apos;t delete the webhook. Try again.</p>
      )}

      <section className="gh-section" aria-labelledby="gh-hooks">
        <h2 id="gh-hooks" className="group-head">
          Your webhooks <span className="n">{hooks.length} of {HOOK_LIMIT}</span>
        </h2>
        {hooksFailed && <p role="alert" className="alert">Couldn&apos;t load your webhooks. Reload the page to try again.</p>}
        {toDelete && (
          <form action={deleteHookAction.bind(null, toDelete.id)} className="gh-confirm" aria-labelledby="gh-confirm-title">
            <h3 id="gh-confirm-title">Delete the webhook “{toDelete.label}”?</h3>
            <p>
              GitHub will get “not found” if it keeps sending to it, so its pull requests will stop ticking items. Its delivery log below is deleted
              too. This can&apos;t be undone.
            </p>
            <div className="actions">
              <button type="submit" className="btn btn-danger">Delete webhook</button>
              <AppLink href="/settings/github" className="btn">Keep it</AppLink>
            </div>
          </form>
        )}
        {!hooksFailed && hooks.length === 0 ? (
          <p className="empty-row">No webhooks yet. Add one below to start.</p>
        ) : (
          <ul className="rows gh-hooks">
            {hooks.map((h) => (
              <li key={h.id} className="row">
                <span className="row-main">
                  <span className="gh-label">{h.label}</span>
                  <span className="small muted">
                    Made {when(h.created_at, timeZone)} · {h.last_delivery_at ? `last delivery ${when(h.last_delivery_at, timeZone)}` : "no deliveries yet"}
                  </span>
                </span>
                <AppLink href={`/settings/github?delete=${h.id}`} className="btn btn-small btn-quiet-danger" aria-label={`Delete webhook ${h.label}`}>
                  Delete
                </AppLink>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="gh-section" aria-labelledby="gh-add">
        <h2 id="gh-add" className="group-head">Add a webhook</h2>
        {isDemo ? (
          <p className="lede">Webhooks are not available in the demo. Sign in with your own email to connect a repository.</p>
        ) : (
          <GithubHookForm atLimit={hooks.length >= HOOK_LIMIT} />
        )}
      </section>

      <section className="gh-section" aria-labelledby="gh-log">
        <h2 id="gh-log" className="group-head">
          Recent deliveries <span className="n">{rows.length}</span>
        </h2>
        {rowsFailed && <p role="alert" className="alert">Couldn&apos;t load the deliveries. Reload the page to try again.</p>}
        {!rowsFailed && rows.length === 0 ? (
          <p className="empty-row">Nothing has arrived from GitHub yet. When a webhook is set up and a pull request is merged, it shows here.</p>
        ) : (
          <ul className="rows gh-log">
            {rows.map((d) => (
              <li key={d.id} className="row">
                <span className="row-main">
                  <span className="gh-pr">
                    {d.pr_number !== null ? <span className="mono">#{d.pr_number}</span> : null}
                    {d.pr_number !== null && d.pr_title ? " " : null}
                    {d.pr_title}
                    {d.pr_number === null && !d.pr_title ? <span className="muted">{d.event === "ping" ? "Test message" : `${d.event} event`}</span> : null}
                  </span>
                  <span className="small muted gh-repo">{d.repository ?? "Unknown repository"}</span>
                  <span className="gh-outcome">{outcomeText(d)}</span>
                </span>
                <time className="due" dateTime={d.received_at}>{when(d.received_at, timeZone)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppFrame>
  );
}
