"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { deleteNoteAction, makeTaskAction, pinNoteAction, savePadNoteAction } from "@/app/(hq)/notes/actions";
import type { Note } from "@/lib/notes/data";
import { dayLabel, editedLabel, groupByDay } from "@/lib/notes/days";
import { KIND_LABEL, NOTE_KINDS, NOTE_MAX, NOTE_TITLE_MAX, noteHeading, parsePadNote } from "@/lib/notes/input";
import { plainText } from "@/lib/notes/marks";
import { AppLink } from "./app-link";
import { NoteText } from "./note-text";
import { Icon } from "./icons";
import { Words, type WordsHandle } from "./pad-words";

// The scratch pad (spec P74, plan slices 61 to 65). It lives in the signed-in frame, so it
// stays on screen with whatever is being typed while the page beside it changes. A computer
// shows it as a column on the right that folds away to a tab; a phone opens it over the whole
// screen from the Note button. The Scratch pad page shows the same pad at full width.

export type PadProject = { id: string; name: string; color: string | null };
// What is being typed. `key` tells one open note from the next, so a save that finishes late
// is not mistaken for the note that is open now.
type Draft = { key: number; id: string | null; title: string; body: string; project: string; kind: string };
type Status = { state: "idle" } | { state: "saving" } | { state: "saved" } | { state: "problem"; message: string };

// What the list is narrowed to. Kept with the pad, so it is still set after a note is opened.
type Filters = { search: string; kind: string; project: string };
const NO_PROJECT = "none";

type Pad = {
  notes: Note[];
  filters: Filters;
  setFilters: (patch: Partial<Filters>) => void;
  pinNote: (id: string, pinned: boolean) => Promise<void>;
  projects: PadProject[];
  zone: string;
  today: string;
  draft: Draft | null;
  status: Status;
  open: boolean;
  sheet: boolean;
  setOpen: (open: boolean) => void;
  setSheet: (sheet: boolean) => void;
  startNote: (project?: string) => void;
  openNote: (note: Note) => void;
  closeNote: () => void;
  edit: (patch: Partial<Omit<Draft, "key" | "id">>) => void;
  removeNote: (id: string) => Promise<void>;
  makeTask: (id: string, project: string) => Promise<void>;
};

const PadContext = createContext<Pad | null>(null);
function usePad(): Pad {
  const pad = useContext(PadContext);
  if (!pad) throw new Error("The scratch pad is only available inside the signed-in frame.");
  return pad;
}

const COOKIE = "hq-pad";
const SAVE_AFTER_MS = 700;
const OFFLINE = "HQ couldn't be reached. Your words are still here; they save when you type again.";
const byEdited = (a: Note, b: Note) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0);
const draftOf = (key: number, note: Note): Draft => ({ key, id: note.id, title: note.title ?? "", body: note.body, project: note.project_id ?? "", kind: note.kind ?? "" });

export function PadProvider({
  notes: fromServer,
  projects,
  zone,
  today,
  startOpen,
  children,
}: {
  notes: Note[];
  projects: PadProject[];
  zone: string;
  today: string;
  startOpen: boolean;
  children: React.ReactNode;
}) {
  const [notes, setNotes] = useState(fromServer);
  // When the frame is drawn again (after a task is made, say) it brings a fresh list.
  const [seen, setSeen] = useState(fromServer);
  if (seen !== fromServer) {
    setSeen(fromServer);
    setNotes(fromServer);
  }
  const [draft, setDraft] = useState<Draft | null>(null);
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const [open, setOpenState] = useState(startOpen);
  const [sheet, setSheet] = useState(false);
  const [filters, setAllFilters] = useState<Filters>({ search: "", kind: "", project: "" });
  const setFilters = useCallback((patch: Partial<Filters>) => setAllFilters((f) => ({ ...f, ...patch })), []);

  // Saving runs outside rendering: the latest words, the wait before a save, the saves still
  // on their way (one after another, so an older save never lands on top of a newer one), and
  // the id a brand-new note was given by its first save.
  const latest = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const ids = useRef(new Map<number, string>());
  const keys = useRef(0);

  const put = useCallback((note: Note) => setNotes((list) => [note, ...list.filter((n) => n.id !== note.id)].sort(byEdited)), []);

  const save = useCallback(
    (snapshot: Draft) => {
      queue.current = queue.current.then(async () => {
        const id = snapshot.id ?? ids.current.get(snapshot.key) ?? null;
        const current = () => latest.current?.key === snapshot.key;
        try {
          const result = await savePadNoteAction({ id, title: snapshot.title, body: snapshot.body, project: snapshot.project, kind: snapshot.kind });
          if (!result.ok) {
            if (current()) setStatus({ state: "problem", message: result.message });
            return;
          }
          ids.current.set(snapshot.key, result.note.id);
          put(result.note);
          if (!current()) return;
          if (latest.current && latest.current.id === null) {
            latest.current = { ...latest.current, id: result.note.id };
            setDraft((d) => (d && d.key === snapshot.key ? { ...d, id: result.note.id } : d));
          }
          // Still typing: the next save is already waiting, so it is not "saved" yet.
          if (timer.current === null) setStatus({ state: "saved" });
        } catch {
          if (current()) setStatus({ state: "problem", message: OFFLINE });
        }
      });
      return queue.current;
    },
    [put],
  );

  // Send what is typed now, without waiting. An empty note is never sent.
  const flush = useCallback((): Promise<void> => {
    if (timer.current !== null) clearTimeout(timer.current);
    const pending = timer.current !== null;
    timer.current = null;
    const now = latest.current;
    if (!now || !pending) return queue.current;
    const checked = parsePadNote({ title: now.title, body: now.body, project: now.project, kind: now.kind });
    if (!checked.ok) {
      const everSaved = now.id !== null || ids.current.has(now.key);
      const empty = now.title.trim() === "" && now.body.trim() === "";
      setStatus(empty && !everSaved ? { state: "idle" } : { state: "problem", message: checked.message });
      return queue.current;
    }
    return save(now);
  }, [save]);

  const edit = useCallback(
    (patch: Partial<Omit<Draft, "key" | "id">>) => {
      if (!latest.current) return;
      const next = { ...latest.current, ...patch };
      latest.current = next;
      setDraft(next);
      setStatus({ state: "saving" });
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
    },
    [flush],
  );

  const show = useCallback(
    (next: Draft | null) => {
      void flush();
      latest.current = next;
      setDraft(next);
      setStatus({ state: "idle" });
    },
    [flush],
  );
  const startNote = useCallback((project = "") => show({ key: ++keys.current, id: null, title: "", body: "", project, kind: "" }), [show]);
  const openNote = useCallback((note: Note) => show(draftOf(++keys.current, note)), [show]);
  const closeNote = useCallback(() => show(null), [show]);

  const setOpen = useCallback(
    (next: boolean) => {
      if (!next) void flush();
      setOpenState(next);
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${COOKIE}=${next ? "open" : "folded"}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    },
    [flush],
  );

  const removeNote = useCallback(async (id: string) => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    await queue.current;
    try {
      const result = await deleteNoteAction(id);
      if (!result.ok) return setStatus({ state: "problem", message: result.message });
      setNotes((list) => list.filter((n) => n.id !== id));
      latest.current = null;
      setDraft(null);
      setStatus({ state: "idle" });
    } catch {
      setStatus({ state: "problem", message: OFFLINE });
    }
  }, []);

  // The pin shows at once and is put back if it could not be saved.
  const pinNote = useCallback(async (id: string, pinned: boolean) => {
    const set = (value: boolean) => setNotes((list) => list.map((n) => (n.id === id ? { ...n, pinned: value } : n)));
    set(pinned);
    try {
      const result = await pinNoteAction(id, pinned);
      if (result.ok) return;
      set(!pinned);
      setStatus({ state: "problem", message: result.message });
    } catch {
      set(!pinned);
      setStatus({ state: "problem", message: OFFLINE });
    }
  }, []);

  const makeTask = useCallback(
    async (id: string, project: string) => {
      await flush();
      try {
        const result = await makeTaskAction(id, project);
        if (!result.ok) return setStatus({ state: "problem", message: result.message });
        put(result.note);
        setStatus({ state: "saved" });
      } catch {
        setStatus({ state: "problem", message: OFFLINE });
      }
    },
    [flush, put],
  );

  // Leaving the tab or closing it sends what is typed straight away.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [flush]);

  const value = useMemo<Pad>(
    () => ({ notes, filters, setFilters, pinNote, projects, zone, today, draft, status, open, sheet, setOpen, setSheet, startNote, openNote, closeNote, edit, removeNote, makeTask }),
    [notes, filters, setFilters, pinNote, projects, zone, today, draft, status, open, sheet, setOpen, startNote, openNote, closeNote, edit, removeNote, makeTask],
  );
  return <PadContext.Provider value={value}>{children}</PadContext.Provider>;
}

// The pad in the frame: a column on a computer, the whole screen on a phone. On the Scratch
// pad page the page itself shows the pad, so the frame's copy steps aside.
// Below this width the pad has no column of its own: it slides over the page when called up
// (the whole screen on a phone) and goes away again. Keep in step with notes.css.
const slidesOver = () => window.matchMedia("(max-width: 1459px)").matches;

export function PadColumn() {
  const pad = usePad();
  const path = usePathname();
  const opener = useRef<HTMLButtonElement>(null);
  const { sheet, setSheet } = pad;
  // Where the pad slides over the page, Escape closes it.
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSheet(false);
      // The button that opens it again is drawn once the pad has gone.
      setTimeout(() => opener.current?.focus(), 0);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheet, setSheet]);
  if (path === "/notes") return null;

  const close = () => {
    if (slidesOver()) pad.setSheet(false);
    else pad.setOpen(false);
    // The button that opens it again is drawn once the pad has gone.
    setTimeout(() => opener.current?.focus(), 0);
  };
  return (
    <>
      <aside className="pad" aria-label="Scratch pad" data-open={pad.open || undefined} data-sheet={pad.sheet || undefined}>
        {pad.draft ? <Editor onClose={close} /> : <List onClose={close} />}
      </aside>
      <button
        ref={opener}
        type="button"
        className="pad-opener"
        onClick={() => {
          if (slidesOver()) pad.setSheet(true);
          else pad.setOpen(true);
        }}
      >
        <Icon name="plus" />
        <span className="pad-opener-wide">Scratch pad</span>
        <span className="pad-opener-phone">Note</span>
      </button>
    </>
  );
}

// The same pad at full width, for the Scratch pad page: the list and the open note side by side.
export function PadWide() {
  const pad = usePad();
  return (
    <section className="pad-wide" aria-label="Scratch pad" data-editing={pad.draft ? "" : undefined}>
      <List />
      {pad.draft ? <Editor /> : <p className="pad-pick">Choose a note on the left, or start a new one.</p>}
    </section>
  );
}

// The project whose page is open, when it is one a note can be tagged with.
const PROJECT_PAGE = /^\/projects\/([0-9a-f-]{36})(?:\/|$)/;
function useHereProject(): string {
  const { projects } = usePad();
  const id = PROJECT_PAGE.exec(usePathname())?.[1] ?? "";
  return projects.some((p) => p.id === id) ? id : "";
}

// A project's own notes, on its page (plan slice 65). They are the pad's notes tagged with
// the project, so a change in the pad shows here at once.
export function ProjectNotes({ project }: { project: string }) {
  const pad = usePad();
  const mine = pad.notes.filter((n) => n.project_id === project);
  // Bring the pad up, whether it is folded (a computer) or closed (a phone).
  const reveal = () => {
    if (slidesOver()) pad.setSheet(true);
    else if (!pad.open) pad.setOpen(true);
  };
  return (
    <section className="project-notes" aria-labelledby="project-notes-title">
      <div className="project-notes-head">
        <h2 id="project-notes-title">Scratch pad notes</h2>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            pad.startNote(project);
            reveal();
          }}
        >
          New note here
        </button>
      </div>
      {mine.length === 0 && <p className="empty-row">No notes for this project yet.</p>}
      {mine.length > 0 && (
        <ul>
          {mine.map((note) => (
            <li key={note.id}>
              <button
                type="button"
                className="project-note-open"
                onClick={() => {
                  pad.openNote(note);
                  reveal();
                }}
              >
                {note.pinned && <Icon name="pin" />}
                <span>{noteHeading(note)}</span>
              </button>
              {(note.title !== null || note.body.includes("\n")) && note.body.trim() !== "" && <NoteText body={note.body} />}
              <p className="project-note-meta">
                {note.kind && <span className="pad-pill pad-pill-kind">{KIND_LABEL[note.kind]}</span>}
                {note.item && <span className="pad-pill">Task: {note.item.title}</span>}
                <span className="pad-when">Edited {editedLabel(note.updated_at, pad.zone, pad.today)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CloseButtons({ onClose }: { onClose?: () => void }) {
  if (!onClose) return null;
  return (
    <>
      <button type="button" className="pad-icon pad-fold" aria-label="Fold the scratch pad away" onClick={onClose}>
        <Icon name="fold" />
      </button>
      <button type="button" className="pad-icon pad-close" aria-label="Close the scratch pad" onClick={onClose}>
        <Icon name="close" />
      </button>
    </>
  );
}

function List({ onClose }: { onClose?: () => void }) {
  const pad = usePad();
  const here = useHereProject();
  const { notes, filters } = pad;
  const search = filters.search.trim().toLowerCase();
  const shown = notes.filter(
    (n) =>
      (filters.kind === "" || n.kind === filters.kind) &&
      (filters.project === "" || (filters.project === NO_PROJECT ? n.project_id === null : n.project_id === filters.project)) &&
      (search === "" || `${n.title ?? ""}\n${n.body}`.toLowerCase().includes(search)),
  );
  // Pinned notes first, whatever their date; the rest under the day they were last edited.
  const pinned = shown.filter((n) => n.pinned);
  const days = [
    ...(pinned.length > 0 ? [{ label: "Pinned", notes: pinned }] : []),
    ...groupByDay(shown.filter((n) => !n.pinned), pad.zone).map((g) => ({ label: dayLabel(g.day, pad.today), notes: g.notes })),
  ];
  const all = notes.length.toLocaleString("en-US");
  return (
    <div className="pad-list">
      <div className="pad-head">
        <h2>Scratch pad</h2>
        <button type="button" className="btn btn-primary btn-small" onClick={() => pad.startNote(here)}>
          New note
        </button>
        <CloseButtons onClose={onClose} />
      </div>
      <div className="pad-find">
        <label className="pad-search">
          <Icon name="all" />
          <input type="search" aria-label="Search the scratch pad" placeholder="Search" value={filters.search} onChange={(e) => pad.setFilters({ search: e.target.value })} />
        </label>
        <div className="pad-filters">
          <div className="pad-kinds" role="group" aria-label="Type">
            {[["", "All"], ["idea", "Ideas"], ["note", "Notes"], ["later", "Later"]].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={filters.kind === value} onClick={() => pad.setFilters({ kind: value })}>
                {label}
              </button>
            ))}
          </div>
          <select aria-label="Filter by project" value={filters.project} onChange={(e) => pad.setFilters({ project: e.target.value })}>
            <option value="">All projects</option>
            {pad.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value={NO_PROJECT}>No project</option>
          </select>
        </div>
      </div>
      <div className="pad-scroll">
        {notes.length > 0 && shown.length === 0 && <p className="pad-empty">Nothing matches. Clear the search or the filters.</p>}
        {notes.length === 0 && <p className="pad-empty">No notes yet. Press New note and start typing: it saves by itself.</p>}
        {days.map((group) => (
          <section key={group.label}>
            <h3 className="pad-day">{group.label}</h3>
            <ul className="pad-notes" aria-label={`Notes, ${group.label}`}>
              {group.notes.map((note) => (
                <NoteRow key={note.id} note={note} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="pad-foot-note">{shown.length === notes.length ? (notes.length === 1 ? "1 note" : `${all} notes`) : `${shown.length.toLocaleString("en-US")} of ${all} notes`}</p>
    </div>
  );
}

function NoteRow({ note }: { note: Note }) {
  const pad = usePad();
  const heading = noteHeading(note);
  const project = pad.projects.find((p) => p.id === note.project_id);
  return (
    <li>
      <button type="button" className="pad-note" aria-current={pad.draft?.id === note.id ? "true" : undefined} onClick={() => pad.openNote(note)}>
        <span className="pad-note-title">
          {note.pinned && <Icon name="pin" />}
          <span>{heading}</span>
        </span>
        {note.title !== null && note.body.trim() !== "" && <span className="pad-note-words">{plainText(note.body)}</span>}
        <span className="pad-note-meta">
          {project && (
            <span className="pad-pill">
              <span className="pc-dot" data-pc={project.color ?? undefined} aria-hidden="true" />
              {project.name}
            </span>
          )}
          {note.kind && <span className="pad-pill pad-pill-kind">{KIND_LABEL[note.kind]}</span>}
          {note.item && <span className="pad-pill pad-pill-task">Task: {note.item.title}</span>}
          <span className="pad-when">{editedLabel(note.updated_at, pad.zone, pad.today)}</span>
        </span>
      </button>
    </li>
  );
}

function Editor({ onClose }: { onClose?: () => void }) {
  const pad = usePad();
  const draft = pad.draft!;
  const note = draft.id ? pad.notes.find((n) => n.id === draft.id) : undefined;
  const box = useRef<WordsHandle>(null);
  // A note that has just been opened or started is ready to type in.
  useEffect(() => {
    box.current?.focus();
  }, [draft.key]);

  const length = draft.body.length;
  const said =
    pad.status.state === "saving"
      ? "Saving…"
      : note
        ? `${pad.status.state === "saved" ? "Saved · edited" : "Edited"} ${editedLabel(note.updated_at, pad.zone, pad.today)}`
        : "Nothing to save yet";
  return (
    <div className="pad-editor">
      <div className="pad-head">
        <button type="button" className="pad-icon" aria-label="All notes" onClick={pad.closeNote}>
          <Icon name="back" />
        </button>
        <p role="status" className="pad-status">
          {pad.status.state === "problem" ? "Not saved" : said}
        </p>
        {note && (
          <button type="button" className="pad-icon pad-pin" aria-label="Pin this note" aria-pressed={note.pinned} onClick={() => void pad.pinNote(note.id, !note.pinned)}>
            <Icon name="pin" />
          </button>
        )}
        <CloseButtons onClose={onClose} />
      </div>
      <input className="pad-title" aria-label="Title" placeholder="Title (optional)" maxLength={NOTE_TITLE_MAX} value={draft.title} onChange={(e) => pad.edit({ title: e.target.value })} />
      <div className="pad-tags">
        <select aria-label="Project" value={draft.project} onChange={(e) => pad.edit({ project: e.target.value })}>
          <option value="">No project</option>
          {pad.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          {draft.project !== "" && !pad.projects.some((p) => p.id === draft.project) && <option value={draft.project}>A project that is not active</option>}
        </select>
        <select aria-label="Type" value={draft.kind} onChange={(e) => pad.edit({ kind: e.target.value })}>
          <option value="">No type</option>
          {NOTE_KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </div>
      <Words key={draft.key} ref={box} first={draft.body} onChange={(body) => pad.edit({ body })} />
      {length > NOTE_MAX * 0.9 && (
        <p className="pad-count" data-over={length > NOTE_MAX || undefined}>
          {length.toLocaleString("en-US")} of 10,000 characters
        </p>
      )}
      {pad.status.state === "problem" && (
        <p role="alert" className="pad-problem">
          {pad.status.message}
        </p>
      )}
      {note && <NoteActions key={note.id} note={note} />}
    </div>
  );
}

// What can be done with a saved note: make it a task (it stays, marked), or delete it.
function NoteActions({ note }: { note: Note }) {
  const pad = usePad();
  // The task goes to the note's own project unless another place is chosen.
  const [chosen, setChosen] = useState<string | null>(null);
  const tagged = pad.draft?.project ?? "";
  const where = chosen ?? (pad.projects.some((p) => p.id === tagged) ? tagged : "");
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    await work();
    setBusy(false);
  };
  return (
    <div className="pad-actions">
      {note.item ? (
        <p className="pad-made">
          Made into a task:{" "}
          <AppLink href={`/items/${note.item.id}`} onClick={() => pad.setSheet(false)}>
            {note.item.title}
          </AppLink>
          {note.item.done ? " (done)" : ""}
        </p>
      ) : (
        <div className="pad-make">
          <label>
            <span>Where the task goes</span>
            <select value={where} onChange={(e) => setChosen(e.target.value)}>
              <option value="">Inbox</option>
              {pad.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-small" disabled={busy} onClick={() => run(() => pad.makeTask(note.id, where))}>
            Make a task
          </button>
        </div>
      )}
      <details className="pad-delete">
        <summary>Delete</summary>
        <div>
          <span>Delete this note for good?{note.item ? " The task stays." : ""}</span>
          <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={() => run(() => pad.removeNote(note.id))}>
            Delete note
          </button>
        </div>
      </details>
    </div>
  );
}
