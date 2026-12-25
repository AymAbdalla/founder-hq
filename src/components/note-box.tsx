"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { saveNoteAction } from "@/app/(hq)/notes/actions";
import { NOTE_MAX } from "@/lib/notes/input";
import { AppLink } from "./app-link";

const OFFLINE = "HQ couldn't be reached. Try again when you're back online.";
type State = { problem: string; saved: number };

// The box a note is typed into: on the scratch pad, and in the Note panel on every page. When
// a note is refused the text stays, and the reason is given in words (spec P74, P48).
export function NoteBox({ label, autoFocus = false, link = false }: { label: string; autoFocus?: boolean; link?: boolean }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const [state, action, pending] = useActionState(
    async (prev: State, form: FormData): Promise<State> => {
      try {
        const result = await saveNoteAction(form);
        if (!result.ok) return { problem: result.message, saved: prev.saved };
        // The box empties only if it still holds what was sent.
        setText((now) => (now === form.get("note") ? "" : now));
        box.current?.focus();
        return { problem: "", saved: prev.saved + 1 };
      } catch {
        return { problem: OFFLINE, saved: prev.saved };
      }
    },
    { problem: "", saved: 0 },
  );
  useEffect(() => {
    if (autoFocus) box.current?.focus();
  }, [autoFocus]);
  const over = text.trim().length > NOTE_MAX;

  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="note-box" aria-label={label} noValidate>
      <textarea ref={box} name="note" rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Note" placeholder="Write a quick note. It is not a task until you say so." />
      <div className="note-box-foot">
        <span className="note-count" data-over={over || undefined}>
          {text.trim().length.toLocaleString("en-US")} of 2,000 characters
        </span>
        <button type="submit" className="btn btn-primary btn-small" disabled={pending}>
          Save note
        </button>
      </div>
      {state.problem && (
        <p role="alert" className="note-problem">
          {state.problem}
        </p>
      )}
      <p role="status" className="note-saved" key={state.saved}>
        {state.saved > 0 && !state.problem ? "Saved to the scratch pad." : ""}
        {link && state.saved > 0 && !state.problem && (
          <>
            {" "}
            <AppLink href="/notes">Open the scratch pad</AppLink>
          </>
        )}
      </p>
    </form>
  );
}

// The Note button, on every page. It opens a small panel over the page, so a note is saved
// without leaving the page. Before the page's code has loaded, the button is a plain form that
// goes to the scratch pad, where the same box is.
export function QuickNote() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="quick-note" data-open={open || undefined}>
      {open && (
        <section className="quick-panel" role="dialog" aria-label="Quick note">
          <div className="quick-head">
            <h2>Quick note</h2>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
            >
              Close
            </button>
          </div>
          <NoteBox label="Quick note" autoFocus link />
        </section>
      )}
      <form
        action="/notes"
        onSubmit={(e) => {
          e.preventDefault();
          setOpen((now) => !now);
        }}
      >
        <button ref={button} type="submit" className="note-fab" aria-expanded={hydrated ? open : undefined}>
          <span aria-hidden="true">+</span> Note
        </button>
      </form>
    </div>
  );
}
