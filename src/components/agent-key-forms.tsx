"use client";

import { useRef, useState, useTransition } from "react";
import { createConnectionAction, replaceKeyAction, type KeyResult } from "@/app/(hq)/settings/agents/actions";
import { AppLink } from "@/components/app-link";
import { CopyField } from "@/components/github-hook-form";
import { AGENTS, AGENT_LABEL, CONNECTION_LABEL_MAX, LEVEL_HELP, LEVEL_LABEL, OFFERED_LEVELS } from "@/lib/agents/levels";

const OFFLINE: KeyResult = { ok: false, message: "Not made: HQ couldn't be reached. Try again when you're back online." };

function Refused({ result, proofFor }: { result: KeyResult | null; proofFor: string }) {
  if (!result || result.ok) return null;
  return (
    <p className="form-alert">
      {result.message} {result.proof && <AppLink href={`/settings/sign-in/confirm?for=${proofFor}`}>Confirm it&apos;s you</AppLink>}
    </p>
  );
}

// The key, shown once. It lives only in this component's memory: a reload, or leaving the
// page, loses it, and HQ cannot show it again because it keeps only a one-way hash.
function KeyShown({ result, id }: { result: Extract<KeyResult, { ok: true }>; id: string }) {
  return (
    <section className="gh-new agent-key" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Key made for “{result.label}”. Paste it into the tool now.</h3>
      <p className="gh-warn">
        <strong>This is the only time the key is shown.</strong> HQ cannot show it again. If you lose it, use Replace key. Treat it like a password: anyone who has it can do what
        this connection may do, until you disconnect it.
      </p>
      <CopyField id={`${id}-key`} label="Connection key" value={result.key} />
      <CopyField id={`${id}-url`} label="Address" value={result.url} />
      <h4>In the Claude app</h4>
      <ol className="gh-steps">
        <li>Open Settings, then Connectors, then Add custom connector.</li>
        <li>Paste the address above.</li>
        <li>For sign-in, choose API key, and paste the connection key above.</li>
        <li>Ask it to list your Founder HQ projects.</li>
      </ol>
      <h4>In Claude Code, on one computer</h4>
      <p className="small">Run this once in a terminal. Claude Code keeps the key as plain text in its settings file on that computer.</p>
      <CopyField id={`${id}-command`} label="Command" value={result.command} />
    </section>
  );
}

export function AgentConnectForm() {
  const [result, setResult] = useState<KeyResult | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(form: FormData) {
    startTransition(async () => {
      try {
        const made = await createConnectionAction(form);
        setResult(made);
        if (made.ok) formRef.current?.reset();
      } catch {
        setResult(OFFLINE);
      }
    });
  }

  if (result?.ok) {
    return (
      <div className="gh-add">
        <KeyShown result={result} id="agent-new" />
        <p>
          <AppLink className="btn" href="/settings/agents">Done</AppLink>
        </p>
      </div>
    );
  }

  return (
    <div className="gh-add">
      <form ref={formRef} action={submit} className="form gh-form" noValidate>
        <div className="field">
          <label htmlFor="agent-label">Name (for example the tool and the computer)</label>
          <input id="agent-label" name="label" maxLength={CONNECTION_LABEL_MAX} autoComplete="off" required />
        </div>
        <fieldset className="choice">
          <legend>Which tool</legend>
          {AGENTS.map((a, i) => (
            <label key={a}>
              <input type="radio" name="agent" value={a} defaultChecked={i === 0} /> {AGENT_LABEL[a]}
            </label>
          ))}
        </fieldset>
        <fieldset className="choice">
          <legend>What it may do</legend>
          {OFFERED_LEVELS.map((l) => (
            <label key={l}>
              <input type="radio" name="level" value={l} defaultChecked={l === "add"} />
              <span>
                <b>{LEVEL_LABEL[l]}.</b> {LEVEL_HELP[l]}
              </span>
            </label>
          ))}
          <p className="small muted">No level lets a tool delete anything.</p>
        </fieldset>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={pending}>
            Create key
          </button>
          <AppLink className="btn" href="/settings/agents">Cancel</AppLink>
        </div>
      </form>
      <div role="status">
        <Refused result={result} proofFor="agent-new" />
      </div>
    </div>
  );
}

export function ReplaceKey({ id, label }: { id: string; label: string }) {
  const [result, setResult] = useState<KeyResult | null>(null);
  const [pending, startTransition] = useTransition();

  function replace() {
    startTransition(async () => {
      try {
        setResult(await replaceKeyAction(id, label));
      } catch {
        setResult(OFFLINE);
      }
    });
  }

  return (
    <div className="agent-replace">
      <button type="button" className="btn btn-small" onClick={replace} disabled={pending} aria-label={`Replace the key of ${label}`}>
        Replace key
      </button>
      <div role="status">
        <Refused result={result} proofFor="agents" />
      </div>
      {result?.ok && <KeyShown result={result} id={`agent-${id}`} />}
    </div>
  );
}
