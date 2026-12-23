"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useSyncExternalStore, useTransition } from "react";
import type { FormResult, SaveResult } from "@/app/(hq)/daily/actions";
import { AppLink } from "@/components/app-link";
import { AREAS, AREA_LABEL, BODY_MAX, LINK_MAX, NAME_MAX, TITLE_MAX } from "@/lib/daily/input";

const subscribeNever = () => () => {};
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
const serverZone = () => "";

const OFFLINE = "Not saved: HQ couldn't be reached. Your text is still here. Try again when you're back online.";

function AreaSelect({ id, name, defaultValue, required = false, empty = "No area" }: { id: string; name: string; defaultValue: string; required?: boolean; empty?: string }) {
  return (
    <select id={id} name={name} defaultValue={defaultValue} required={required}>
      {!required && <option value="">{empty}</option>}
      {required && <option value="">Choose…</option>}
      {AREAS.map((a) => (
        <option key={a} value={a}>
          {AREA_LABEL[a]}
        </option>
      ))}
    </select>
  );
}

// A small form that saves in place. On a refusal it says why in plain words and keeps what was
// typed; on success it can clear itself (`clearOnSaved`) and says so.
export function DailyInlineForm({
  action,
  submitLabel,
  savedText,
  clearOnSaved = false,
  className = "dform",
  children,
}: {
  action: (form: FormData) => Promise<FormResult>;
  submitLabel: string;
  savedText: string;
  clearOnSaved?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaved(false);
    startTransition(async () => {
      try {
        const result = await action(data);
        if (result.ok) {
          setProblems([]);
          setSaved(true);
          if (clearOnSaved) ref.current?.reset();
        } else {
          setProblems(result.problems);
        }
      } catch {
        setProblems([OFFLINE]);
      }
    });
  }

  return (
    <form ref={ref} onSubmit={submit} className={className} noValidate>
      {problems.length > 0 && (
        <div role="alert" className="form-alert">
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      )}
      <div className="dform-fields">{children}</div>
      <div className="dform-actions">
        <button type="submit" className="btn btn-small" disabled={pending}>
          {submitLabel}
        </button>
        <span role="status" className="dform-saved">
          {saved ? savedText : ""}
        </span>
      </div>
    </form>
  );
}

// The fields of a must-do: title, area and link. `prefix` keeps ids unique when several forms share a page.
export function MustDoFields({ prefix, title = "", area = "", link = "" }: { prefix: string; title?: string; area?: string; link?: string }) {
  return (
    <>
      <div className="field">
        <label htmlFor={`${prefix}-title`}>Must-do</label>
        <input id={`${prefix}-title`} name="title" defaultValue={title} maxLength={TITLE_MAX} autoComplete="off" placeholder="Walk for 20 minutes" />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-area`}>Area</label>
        <AreaSelect id={`${prefix}-area`} name="area" defaultValue={area} />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-link`}>Link (optional)</label>
        <input id={`${prefix}-link`} name="link" defaultValue={link} maxLength={LINK_MAX} autoComplete="off" inputMode="url" placeholder="https://" />
      </div>
    </>
  );
}

export function RuleFields({ prefix, area = "", body = "" }: { prefix: string; area?: string; body?: string }) {
  return (
    <>
      <div className="field">
        <label htmlFor={`${prefix}-area`}>Area</label>
        <AreaSelect id={`${prefix}-area`} name="area" defaultValue={area} required />
      </div>
      <div className="field dform-grow">
        <label htmlFor={`${prefix}-body`}>Rule</label>
        <input id={`${prefix}-body`} name="body" defaultValue={body} maxLength={BODY_MAX} autoComplete="off" placeholder="Ship something small every week" />
      </div>
    </>
  );
}

type Row = { title: string; area: string; link: string };
type State = { problems: string[]; values: { name: string; length: string; start: string; rows: Row[] }; attempt: number };

function read(form: FormData): State["values"] {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const titles = form.getAll("mustTitle").map(String);
  const areas = form.getAll("mustArea").map(String);
  const links = form.getAll("mustLink").map(String);
  return { name: text("name"), length: text("length"), start: text("start"), rows: titles.map((title, n) => ({ title, area: areas[n] ?? "", link: links[n] ?? "" })) };
}

// The new-challenge form: a name, a length, a start date and several must-dos at once. The time
// zone is taken from the browser (a hidden field); the server checks it. On any refusal every
// field keeps what was typed.
export function ChallengeForm({ save, today }: { save: (form: FormData) => Promise<SaveResult>; today: string }) {
  const router = useRouter();
  // The browser's zone: empty on the server and until the page is live (the server then falls back
  // to the zone it already knows).
  const zone = useSyncExternalStore(subscribeNever, browserZone, serverZone);
  const [extra, setExtra] = useState(3);
  const [state, action, pending] = useActionState(
    async (prev: State, form: FormData): Promise<State> => {
      const values = read(form);
      try {
        const result = await save(form);
        if (result.ok) {
          router.push(`/daily/challenges/${result.id}`);
          return { problems: [], values, attempt: prev.attempt };
        }
        return { problems: result.problems, values, attempt: prev.attempt + 1 };
      } catch {
        return { problems: [OFFLINE], values, attempt: prev.attempt + 1 };
      }
    },
    { problems: [], values: { name: "", length: "30", start: today, rows: [] }, attempt: 0 },
  );
  const count = Math.max(extra, state.values.rows.length);

  return (
    <form key={state.attempt} action={action} className="form dform-challenge" noValidate>
      <input type="hidden" name="tz" value={zone} readOnly />
      {state.problems.length > 0 && (
        <div role="alert" className="form-alert">
          {state.problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      )}
      <div className="field">
        <label htmlFor="c-name">Name</label>
        <input id="c-name" name="name" defaultValue={state.values.name} maxLength={NAME_MAX} autoComplete="off" placeholder="30-day reset" />
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="c-length">Length in days</label>
          <input id="c-length" name="length" type="number" inputMode="numeric" min={1} max={365} defaultValue={state.values.length} />
        </div>
        <div className="field">
          <label htmlFor="c-start">Start date</label>
          <input id="c-start" name="start" type="date" defaultValue={state.values.start} />
        </div>
      </div>
      <fieldset className="dform-rows">
        <legend>Daily must-dos</legend>
        <p className="hint">Everything here is ticked off each day. Miss one and the next morning is day 1 again. Leave a row empty to skip it.</p>
        {Array.from({ length: count }, (_, n) => {
          const row = state.values.rows[n] ?? { title: "", area: "", link: "" };
          return (
            <div key={n} className="dform-row">
              <div className="field">
                <label htmlFor={`c-title-${n}`}>Must-do {n + 1}</label>
                <input id={`c-title-${n}`} name="mustTitle" defaultValue={row.title} maxLength={TITLE_MAX} autoComplete="off" />
              </div>
              <div className="field">
                <label htmlFor={`c-area-${n}`}>Area</label>
                <AreaSelect id={`c-area-${n}`} name="mustArea" defaultValue={row.area} />
              </div>
              <div className="field">
                <label htmlFor={`c-link-${n}`}>Link (optional)</label>
                <input id={`c-link-${n}`} name="mustLink" defaultValue={row.link} maxLength={LINK_MAX} autoComplete="off" inputMode="url" placeholder="https://" />
              </div>
            </div>
          );
        })}
        <button type="button" className="btn btn-small" onClick={() => setExtra(count + 1)}>
          Add another must-do
        </button>
      </fieldset>
      <p className="hint">Days turn over at midnight in the time zone your browser reports{zone ? ` (${zone})` : ""}.</p>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          Create challenge
        </button>
        <AppLink href="/daily" className="btn">
          Cancel
        </AppLink>
      </div>
    </form>
  );
}
