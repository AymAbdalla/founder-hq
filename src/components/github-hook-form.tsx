"use client";

import { useRef, useState, useTransition } from "react";
import { createHookAction, type CreateHookResult } from "@/app/(hq)/settings/github/actions";
import { HOOK_LABEL_MAX } from "@/lib/github/hook-limits";

const OFFLINE = "Not made: HQ couldn't be reached. Try again when you're back online.";

export function CopyField({ id, label, value }: { id: string; label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="field gh-copy">
      <label htmlFor={id}>{label}</label>
      <div className="gh-copy-line">
        <input id={id} readOnly value={value} autoComplete="off" spellCheck={false} />
        <button type="button" className="btn btn-small" onClick={copy}>
          Copy
        </button>
      </div>
      <p className="saved-msg" role="status">
        {copied ? `${label} copied.` : ""}
      </p>
    </div>
  );
}

// Makes a webhook and shows its address and secret once. The secret lives only in this
// component's memory: a reload, or leaving the page, loses it, and HQ cannot show it again.
export function GithubHookForm({ atLimit }: { atLimit: boolean }) {
  const [result, setResult] = useState<CreateHookResult | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(form: FormData) {
    startTransition(async () => {
      try {
        const made = await createHookAction(form);
        setResult(made);
        if (made.ok) formRef.current?.reset();
      } catch {
        setResult({ ok: false, message: OFFLINE });
      }
    });
  }

  return (
    <div className="gh-add">
      {atLimit ? (
        <p>You have 10 webhooks, the most allowed. Delete one you no longer use to add another.</p>
      ) : (
        <form ref={formRef} action={submit} className="form gh-form" noValidate>
          <div className="field">
            <label htmlFor="gh-label">Name (for example the repository)</label>
            <input id="gh-label" name="label" maxLength={HOOK_LABEL_MAX} autoComplete="off" required />
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={pending}>
              Add a webhook
            </button>
          </div>
        </form>
      )}
      <div role="status">{result && !result.ok && <p className="form-alert">{result.message}</p>}</div>
      {result?.ok && (
        <section className="gh-new" aria-labelledby="gh-new-title">
          <h3 id="gh-new-title">Webhook made. Set it up on GitHub now.</h3>
          <p className="gh-warn">
            <strong>This is the only time the secret is shown.</strong> HQ cannot show it again. If you lose it, delete this webhook and make a new one.
          </p>
          <CopyField id="gh-url" label="Payload URL" value={result.url} />
          <CopyField id="gh-secret" label="Secret" value={result.secret} />
          <ol className="steps gh-steps">
            <li>On GitHub, open the repository, then Settings, Webhooks, Add webhook.</li>
            <li>Paste the payload URL above.</li>
            <li>Set Content type to <code>application/json</code>.</li>
            <li>Paste the secret above.</li>
            <li>Under &ldquo;Which events would you like to trigger this webhook?&rdquo; choose &ldquo;Let me select individual events&rdquo;, then tick only &ldquo;Pull requests&rdquo;.</li>
            <li>Keep Active ticked and press Add webhook. GitHub sends a test message that appears below as ignored.</li>
          </ol>
        </section>
      )}
    </div>
  );
}
