"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { deleteNoteAction, getNoteAction, makeTaskAction, pinNoteAction, savePadNoteAction } from "@/app/(hq)/notes/actions";
import type { Note } from "@/lib/notes/data";
import { dayLabel, editedLabel, groupByDay } from "@/lib/notes/days";
import { KIND_LABEL, NOTE_KINDS, NOTE_MAX, NOTE_TITLE_MAX, noteHeading, noteStamp, parsePadNote } from "@/lib/notes/input";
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
// `gone`: the note was deleted somewhere else, so its words can be saved as a new note.
type Status = { state: "idle" } | { state: "saving" } | { state: "saved" } | { state: "problem"; message: string; gone?: boolean };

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
  notice: string | null;
  held: boolean;
  leaveUnsaved: () => void;
  saveNow: () => void;
  saveAsNew: () => void;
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
const RETRY_AFTER_MS = 4000;
const OFFLINE = "HQ couldn't be reached. Your words are still here, and HQ keeps trying to save them.";
const KEPT_BOTH =
  "This note was changed somewhere else while it was open here. Nothing was overwritten: what you typed here is saved as a separate note, and the other version is still in your list.";
const byEdited = (a: Note, b: Note) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0);
const draftOf = (key: number, note: Note): Draft => ({ key, id: note.id, title: note.title ?? "", body: note.body, project: note.project_id ?? "", kind: note.kind ?? "" });
const hasWords = (draft: Draft) => draft.title.trim() !== "" || draft.body.trim() !== "";
type Saved = { ok: true; note: Note; other?: Note } | { ok: false; message: string; gone?: boolean };
const GONE = " It was deleted somewhere else. Your words are still here.";
// Set by a page as it closes with words on their way, so the page that loads next looks again.
const LEAVING = "hq-pad-leaving";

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
  // A line that stays while the note is open: both versions were kept.
  const [notice, setNotice] = useState<string | null>(null);
  // The person asked to leave a note whose words could not be saved.
  const [held, setHeld] = useState(false);
  const [open, setOpenState] = useState(startOpen);
  const [sheet, setSheet] = useState(false);
  const [filters, setAllFilters] = useState<Filters>({ search: "", kind: "", project: "" });
  const setFilters = useCallback((patch: Partial<Filters>) => setAllFilters((f) => ({ ...f, ...patch })), []);

  // Saving runs outside rendering: the latest words, the wait before a save, the saves still
  // on their way (one after another, so an older save never lands on top of a newer one), and
  // what is known about each open note: the id a brand-new note is saved under, and the
  // last-edited time HQ last gave for it.
  const latest = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const ids = useRef(new Map<number, string>());
  const newIds = useRef(new Map<number, string>());
  const bases = useRef(new Map<number, string>());
  const keys = useRef(0);
  // True from the first key until HQ has the latest words.
  const unsaved = useRef(false);
  // The last save was refused or did not arrive.
  const failed = useRef(false);
  // The fingerprint of a save that is on its way.
  const flying = useRef<string | null>(null);

  const put = useCallback((note: Note) => setNotes((list) => [note, ...list.filter((n) => n.id !== note.id)].sort(byEdited)), []);

  // What goes to HQ for one save.
  const payload = useCallback((snapshot: Draft) => {
    const id = snapshot.id ?? ids.current.get(snapshot.key) ?? null;
    if (id === null && !newIds.current.has(snapshot.key)) newIds.current.set(snapshot.key, crypto.randomUUID());
    return {
      id,
      title: snapshot.title,
      body: snapshot.body,
      project: snapshot.project,
      kind: snapshot.kind,
      base: bases.current.get(snapshot.key) ?? null,
      newId: id === null ? (newIds.current.get(snapshot.key) ?? null) : null,
      own: flying.current,
    };
  }, []);

  // What HQ answered.
  const settle = useCallback(
    (snapshot: Draft, result: Saved) => {
      const current = () => latest.current?.key === snapshot.key;
      if (!result.ok) {
        if (current()) {
          failed.current = true;
          setStatus({ state: "problem", message: result.gone ? `${result.message}${GONE}` : result.message, gone: result.gone });
        }
        return;
      }
      ids.current.set(snapshot.key, result.note.id);
      bases.current.set(snapshot.key, result.note.updated_at);
      put(result.note);
      if (result.other) put(result.other);
      if (!current()) return;
      const now = latest.current!;
      if (now.id !== result.note.id || result.other) {
        // A new note has its id now; or the words were kept as a copy, which is now the open note.
        const title = result.other && now.title === snapshot.title ? (result.note.title ?? "") : now.title;
        latest.current = { ...now, id: result.note.id, title };
        setDraft((d) => (d && d.key === snapshot.key ? { ...d, id: result.note.id, title } : d));
      }
      if (result.other) setNotice(KEPT_BOTH);
      const same = now.title === snapshot.title && now.body === snapshot.body && now.project === snapshot.project && now.kind === snapshot.kind;
      if (!same) return;
      unsaved.current = false;
      failed.current = false;
      setHeld(false);
      // Still typing: the next save is already waiting, so it is not "saved" yet.
      if (timer.current === null) setStatus({ state: "saved" });
    },
    [put],
  );

  const flushRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const save = useCallback(
    (snapshot: Draft) => {
      queue.current = queue.current.then(async () => {
        const sent = parsePadNote({ title: snapshot.title, body: snapshot.body, project: snapshot.project, kind: snapshot.kind });
        try {
          const input = payload(snapshot);
          flying.current = sent.ok ? noteStamp(sent.value) : null;
          settle(snapshot, await savePadNoteAction(input));
        } catch {
          if (latest.current?.key !== snapshot.key) return;
          failed.current = true;
          setStatus({ state: "problem", message: OFFLINE });
          // Try again by itself; coming back online tries at once.
          if (retry.current !== null) clearTimeout(retry.current);
          retry.current = setTimeout(() => void flushRef.current(), RETRY_AFTER_MS);
        } finally {
          flying.current = null;
        }
      });
      return queue.current;
    },
    [payload, settle],
  );

  // Send what is typed now, without waiting. An empty note is never sent.
  const flush = useCallback((): Promise<void> => {
    if (timer.current !== null) clearTimeout(timer.current);
    if (retry.current !== null) clearTimeout(retry.current);
    const due = timer.current !== null || failed.current;
    timer.current = null;
    retry.current = null;
    const now = latest.current;
    if (!now || !due || !unsaved.current) return queue.current;
    const checked = parsePadNote({ title: now.title, body: now.body, project: now.project, kind: now.kind });
    if (!checked.ok) {
      const everSaved = now.id !== null || ids.current.has(now.key);
      const empty = !hasWords(now);
      failed.current = !(empty && !everSaved);
      setStatus(failed.current ? { state: "problem", message: checked.message } : { state: "idle" });
      return queue.current;
    }
    failed.current = false;
    return save(now);
  }, [save]);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const edit = useCallback(
    (patch: Partial<Omit<Draft, "key" | "id">>) => {
      if (!latest.current) return;
      const next = { ...latest.current, ...patch };
      latest.current = next;
      unsaved.current = true;
      setDraft(next);
      setHeld(false);
      setStatus({ state: "saving" });
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
    },
    [flush],
  );

  const swap = useCallback((next: Draft | null) => {
    if (timer.current !== null) clearTimeout(timer.current);
    if (retry.current !== null) clearTimeout(retry.current);
    timer.current = null;
    retry.current = null;
    unsaved.current = false;
    failed.current = false;
    latest.current = next;
    setDraft(next);
    setNotice(null);
    setHeld(false);
    setStatus({ state: "idle" });
  }, []);
  // Show another note, or the list. Words that are not saved yet are sent first, and a note
  // whose words could not be saved stays open until they are, or the person says to leave.
  const show = useCallback(
    (make: () => Draft | null) => {
      const leaving = latest.current;
      if (!leaving || !unsaved.current) return swap(make());
      void flush().then(() => {
        if (latest.current?.key !== leaving.key) return;
        if (unsaved.current && failed.current && hasWords(latest.current)) return setHeld(true);
        // Typed again while that save was on its way: send it too, then go.
        if (unsaved.current && hasWords(latest.current)) void flush();
        swap(make());
      });
    },
    [flush, swap],
  );
  const open1 = useCallback(
    (note: Note): Draft => {
      const key = ++keys.current;
      bases.current.set(key, note.updated_at);
      return draftOf(key, note);
    },
    [],
  );
  const startNote = useCallback((project = "") => show(() => ({ key: ++keys.current, id: null, title: "", body: "", project, kind: "" })), [show]);
  // Opening a note asks HQ for it first: the list here may be older than the note.
  const openNote = useCallback(
    (note: Note) => {
      void getNoteAction(note.id)
        .catch(() => ({ ok: false }) as const)
        .then((fresh) => {
          if (fresh.ok && fresh.note === null) return setNotes((list) => list.filter((n) => n.id !== note.id));
          const newest = fresh.ok && fresh.note ? fresh.note : note;
          if (newest !== note) put(newest);
          show(() => open1(newest));
        });
    },
    [show, open1, put],
  );
  // The open note was deleted somewhere else: keep its words as a new note.
  const saveAsNew = useCallback(() => {
    const now = latest.current;
    if (!now) return;
    const gone = now.id ?? ids.current.get(now.key);
    ids.current.delete(now.key);
    bases.current.delete(now.key);
    newIds.current.delete(now.key);
    latest.current = { ...now, id: null };
    setDraft(latest.current);
    setNotes((list) => list.filter((n) => n.id !== gone));
    unsaved.current = true;
    failed.current = true;
    setStatus({ state: "saving" });
    void flushRef.current();
  }, []);
  const closeNote = useCallback(() => show(() => null), [show]);
  const leaveUnsaved = useCallback(() => swap(null), [swap]);
  const saveNow = useCallback(() => {
    if (!latest.current) return;
    setStatus({ state: "saving" });
    failed.current = true;
    void flush();
  }, [flush]);

  const setOpen = useCallback(
    (next: boolean) => {
      if (!next) void flush();
      setOpenState(next);
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${COOKIE}=${next ? "open" : "folded"}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    },
    [flush],
  );

  const removeNote = useCallback(
    async (id: string) => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      await queue.current;
      try {
        const result = await deleteNoteAction(id);
        if (!result.ok) return setStatus({ state: "problem", message: result.message });
        setNotes((list) => list.filter((n) => n.id !== id));
        swap(null);
      } catch {
        setStatus({ state: "problem", message: OFFLINE });
      }
    },
    [swap],
  );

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

  // A page that is reloading, closing or going to another address cancels an ordinary save.
  // Its last words go as a request the browser finishes by itself.
  const sendOnLeave = useCallback(() => {
    const now = latest.current;
    if (!now || !unsaved.current) return;
    if (!parsePadNote({ title: now.title, body: now.body, project: now.project, kind: now.kind }).ok) return;
    const input = payload(now);
    try {
      sessionStorage.setItem(LEAVING, String(Date.now()));
    } catch {
      // No storage: the next page still looks once after loading.
    }
    void fetch("/notes/save", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(input) })
      .then((response) => response.json() as Promise<Saved>)
      // The page is usually gone by now. If it is still here (it was kept for the Back button), take the answer.
      .then((result) => settle(now, result))
      .catch(() => undefined);
  }, [payload, settle]);

  // A tab that is looked at again brings in what was changed elsewhere.
  const catchUp = useCallback(async () => {
    try {
      // A plain request, so it never waits in line with, or holds up, something just pressed.
      const response = await fetch("/notes/list", { cache: "no-store", headers: { accept: "application/json" } });
      const fresh = (await response.json()) as { ok: true; notes: Note[] } | { ok: false };
      if (!fresh.ok || !Array.isArray(fresh.notes)) return;
      setNotes(fresh.notes);
      const now = latest.current;
      if (!now || unsaved.current) return;
      const id = now.id ?? ids.current.get(now.key);
      const stored = fresh.notes.find((n) => n.id === id);
      // The open note has newer words and nothing is being typed here: show them.
      if (stored && stored.updated_at !== bases.current.get(now.key) && latest.current === now) {
        const next = open1(stored);
        latest.current = next;
        setDraft(next);
        setStatus({ state: "idle" });
      }
    } catch {
      // Not reachable just now; the next look tries again.
    }
  }, [open1]);

  // A page reads its notes as it loads, which can be a moment before the last page's closing
  // save has landed. So it looks again shortly after loading, and a few more times when the
  // last page said it was sending words as it closed.
  useEffect(() => {
    let after = [700];
    try {
      const left = Number(sessionStorage.getItem(LEAVING));
      sessionStorage.removeItem(LEAVING);
      if (left && Date.now() - left < 30000) after = [150, 700, 2000, 5000];
    } catch {
      // No storage.
    }
    const timers = after.map((ms) => setTimeout(() => void catchUp(), ms));
    return () => timers.forEach(clearTimeout);
  }, [catchUp]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void flush();
      else void catchUp();
    };
    const onOnline = () => void flush();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", sendOnLeave);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", sendOnLeave);
      window.removeEventListener("online", onOnline);
    };
  }, [flush, sendOnLeave, catchUp]);

  const value = useMemo<Pad>(
    () => ({ notes, filters, setFilters, pinNote, projects, zone, today, draft, status, notice, held, open, sheet, setOpen, setSheet, startNote, openNote, closeNote, leaveUnsaved, saveNow, saveAsNew, edit, removeNote, makeTask }),
    [notes, filters, setFilters, pinNote, projects, zone, today, draft, status, notice, held, open, sheet, setOpen, startNote, openNote, closeNote, leaveUnsaved, saveNow, saveAsNew, edit, removeNote, makeTask],
  );
  return <PadContext.Provider value={value}>{children}</PadContext.Provider>;
}

// The pad in the frame: a box on a computer, the whole screen on a phone. On the Scratch pad
// page the page itself shows the pad, so the frame's copy steps aside.
// From 1960px of screen the box stands open in the empty space beside the page, and whether it
// was left open or folded is remembered. Below that there is no empty space: the box starts
// folded in the bottom right corner, opens over that corner when called up (the whole screen
// on a phone) and goes away again. Keep in step with notes.css.
const slidesOver = () => window.matchMedia("(max-width: 1959px)").matches;

// How many notes get a circle in the box's strip; the rest are in the list.
const STRIP_NOTES = 12;
const circleLetter = (heading: string) => /[\p{L}\p{N}]/u.exec(heading)?.[0].toUpperCase() ?? "•";

// The slim strip down the left of the box: a circle to add a note, one for search and the
// full list, and one for each of the latest notes (pinned ones first).
function Strip() {
  const pad = usePad();
  const here = useHereProject();
  const find = useRef(false);
  const nav = useRef<HTMLElement>(null);
  const toSearch = () => nav.current?.closest(".pad")?.querySelector<HTMLInputElement>(".pad-search input")?.focus();
  // "Search and list" puts the cursor in the search box once the list is drawn.
  useEffect(() => {
    if (!find.current || pad.draft) return;
    find.current = false;
    toSearch();
  }, [pad.draft]);
  const notes = [...pad.notes.filter((n) => n.pinned), ...pad.notes.filter((n) => !n.pinned)].slice(0, STRIP_NOTES);
  return (
    <nav ref={nav} className="pad-strip" aria-label="Jump to a note">
      <button type="button" className="pad-dot pad-dot-tool" aria-label="Add a note" title="Add a note" onClick={() => pad.startNote(here)}>
        <Icon name="plus" />
      </button>
      <button
        type="button"
        className="pad-dot pad-dot-tool"
        aria-label="Search and list"
        title="Search and list"
        aria-pressed={pad.draft === null}
        onClick={() => {
          if (!pad.draft) return toSearch();
          find.current = true;
          pad.closeNote();
        }}
      >
        <Icon name="all" />
      </button>
      {notes.length > 0 && <span className="pad-strip-rule" />}
      {notes.map((note) => {
        const heading = noteHeading(note);
        return (
          <button
            key={note.id}
            type="button"
            className="pad-dot"
            aria-label={`Open: ${heading}`}
            title={heading}
            aria-current={pad.draft?.id === note.id ? "true" : undefined}
            data-pinned={note.pinned || undefined}
            onClick={() => pad.openNote(note)}
          >
            {circleLetter(heading)}
          </button>
        );
      })}
    </nav>
  );
}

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
        {/* The box's title bar. A phone has no box: the list and the note carry their own Close. */}
        <div className="pad-bar">
          <span>Scratch pad</span>
          <button type="button" className="pad-icon" aria-label="Fold the scratch pad away" onClick={close}>
            <Icon name="fold" />
          </button>
        </div>
        <div className="pad-body">
          <Strip />
          {pad.draft ? <Editor onClose={close} /> : <List onClose={close} />}
        </div>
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
        <div role="alert" className="pad-problem">
          <p>
            {pad.status.message}
            {pad.held ? " This note is not saved yet, so it stays open." : ""}
          </p>
          {pad.status.gone && !pad.held && (
            <p className="pad-problem-choices">
              <button type="button" className="btn btn-small" onClick={pad.saveAsNew}>
                Save as a new note
              </button>
            </p>
          )}
          {pad.held && (
            <p className="pad-problem-choices">
              {pad.status.gone && (
                <button type="button" className="btn btn-small" onClick={pad.saveAsNew}>
                  Save as a new note
                </button>
              )}
              <button type="button" className="btn btn-small" onClick={pad.saveNow}>
                Try again
              </button>
              <button type="button" className="btn btn-small btn-quiet-danger" onClick={pad.leaveUnsaved}>
                Leave without saving
              </button>
            </p>
          )}
        </div>
      )}
      {pad.notice && pad.status.state !== "problem" && (
        <p role="alert" className="pad-problem pad-notice">
          {pad.notice}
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
