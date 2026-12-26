import { connection } from "next/server";
import { ReplaceKey } from "@/components/agent-key-forms";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { requireSignedIn } from "@/components/signed-in";
import { listConnections } from "@/lib/agents/connections";
import { AGENT_LABEL, CONNECTION_LIMIT, LEVEL_LABEL, OFFERED_LEVELS, type Level } from "@/lib/agents/levels";
import { isDemoAccount } from "@/lib/demo/account";
import { currentTimeZone } from "@/lib/time-zone";
import { disconnectAction, setLevelAction } from "./actions";

export const metadata = { title: "Agents · Founder HQ" };

const NOTES: Record<string, string> = { disconnected: "Disconnected. That key no longer works.", level: "Saved." };
const ERRORS: Record<string, string> = { disconnect: "Couldn't disconnect it. Try again.", level: "Couldn't change that. Try again." };

// Plan slice 39a (spec P41, P43): the AI tools connected to this account, what each may do,
// when each was last used, and the way to cut one off. Names typed by the person are plain text.
export default async function AgentsPage({ searchParams }: { searchParams: Promise<{ disconnect?: string; done?: string; error?: string }> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const { disconnect, done, error } = await searchParams;
  const [isDemo, timeZone, { connections, failed }] = await Promise.all([isDemoAccount(), currentTimeZone(), listConnections()]);
  const toDisconnect = connections.find((c) => c.id === disconnect) ?? null;
  const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone });
  const levelsFor = (current: Level) => (OFFERED_LEVELS.includes(current) ? OFFERED_LEVELS : [...OFFERED_LEVELS, current]);

  return (
    <AppFrame current="/settings">
      <nav className="crumbs" aria-label="Breadcrumb">
        <AppLink href="/settings">Settings</AppLink> / <span>Agents</span>
      </nav>
      <div className="page-head">
        <h1>Agents</h1>
      </div>

      <section className="gh-section" aria-labelledby="agents-how">
        <h2 id="agents-how" className="group-head">How it works</h2>
        <p className="lede">
          An AI tool such as Claude can read your projects and tasks and add to them. You make a key here and paste it into the tool. The tool can never delete anything, never
          sees another account, and never reaches your sign-in details.
        </p>
        <p className="lede">Every change a tool makes is listed on the task, with a way to undo it. Disconnect a tool here and its next request is refused.</p>
      </section>

      {done && Object.hasOwn(NOTES, done) && <p role="status" className="status">{NOTES[done]}</p>}
      {error && Object.hasOwn(ERRORS, error) && <p role="alert" className="alert">{ERRORS[error]}</p>}

      <section className="gh-section" aria-labelledby="agents-list">
        <h2 id="agents-list" className="group-head">
          Connected <span className="n">{connections.length} of {CONNECTION_LIMIT}</span>
        </h2>
        {failed && <p role="alert" className="alert">Couldn&apos;t load your connections. Reload the page to try again.</p>}
        {toDisconnect && (
          <form action={disconnectAction.bind(null, toDisconnect.id)} className="gh-confirm" aria-labelledby="agent-confirm-title">
            <h3 id="agent-confirm-title">Disconnect “{toDisconnect.label}”?</h3>
            <p>Its key stops working at once. What it already added or changed stays, and you can still undo those on each task.</p>
            <div className="actions">
              <button type="submit" className="btn btn-danger">Disconnect</button>
              <AppLink href="/settings/agents" className="btn">Keep it</AppLink>
            </div>
          </form>
        )}
        {!failed && connections.length === 0 ? (
          <p className="empty-row">No tools connected.</p>
        ) : (
          <ul className="rows agent-rows">
            {connections.map((c) => {
              return (
                <li key={c.id} className="row agent-row">
                  <span className="row-main">
                    <span className="gh-label">{c.label}</span>
                    <span className="gh-outcome">
                      {AGENT_LABEL[c.agent]} · {LEVEL_LABEL[c.level]} · {c.last_used_at ? `last used ${when(c.last_used_at)}` : "never used"}
                      {c.calls_today > 0 ? ` · ${c.calls_today} ${c.calls_today === 1 ? "call" : "calls"} today` : ""}
                    </span>
                    <span className="gh-outcome">{c.ended ? "Its key has ended. Replace the key to use it again." : `Key ends ${day(c.expires_at)}`}</span>
                  </span>
                  {!isDemo && (
                    <span className="agent-actions">
                      <form action={setLevelAction.bind(null, c.id)} className="agent-level">
                        <label htmlFor={`level-${c.id}`} className="sr-only">What {c.label} may do</label>
                        <select id={`level-${c.id}`} name="level" className="chip-select" defaultValue={c.level}>
                          {levelsFor(c.level).map((l) => (
                            <option key={l} value={l}>{LEVEL_LABEL[l]}</option>
                          ))}
                        </select>
                        <button type="submit" className="btn btn-small" aria-label={`Save what ${c.label} may do`}>Save</button>
                      </form>
                      <ReplaceKey id={c.id} label={c.label} />
                      <AppLink href={`/settings/agents?disconnect=${c.id}`} className="btn btn-small btn-quiet-danger" aria-label={`Disconnect ${c.label}`}>
                        Disconnect
                      </AppLink>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {isDemo ? (
          <p className="lede">Connecting a tool isn&apos;t available in the demo.</p>
        ) : connections.length >= CONNECTION_LIMIT ? (
          <p className="lede">You have {CONNECTION_LIMIT} connections, the most allowed. Disconnect one you no longer use to add another.</p>
        ) : (
          <p>
            <AppLink className="btn btn-primary" href="/settings/agents/new">Connect an agent</AppLink>
          </p>
        )}
      </section>
    </AppFrame>
  );
}
