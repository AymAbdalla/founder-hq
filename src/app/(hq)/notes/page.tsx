import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { NoteBox } from "@/components/note-box";
import { requireSignedIn } from "@/components/signed-in";
import { shortDateIn } from "@/lib/dates";
import { listNotes, NOTES_SHOWN } from "@/lib/notes/data";
import { listProjects } from "@/lib/projects/data";
import { currentTimeZone } from "@/lib/time-zone";
import { deleteNoteAction, makeTaskAction } from "./actions";

export const metadata = { title: "Scratch pad · Founder HQ" };

const ERRORS: Record<string, string> = {
  missing: "That note doesn't exist any more.",
  made: "That note was already made into a task.",
  project: "Choose a project from the list.",
  task: "Couldn't make the task. Try again.",
  mark: "The task was made, but the note couldn't be marked. The task is in its list.",
  delete: "Couldn't delete the note. Try again.",
};

// The scratch pad (spec P74): quick notes that are not items yet, newest first. A note is
// shown as plain text. It can be made into a to-do (it stays, marked) or deleted.
export default async function NotesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const params = await searchParams;
  const [notes, projects, zone] = await Promise.all([listNotes(), listProjects("active"), currentTimeZone()]);
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  const list = notes.ok ? notes.value : [];
  const active = projects.ok ? projects.value : [];

  return (
    <AppFrame current="/notes">
      <div className="page-head">
        <h1>Scratch pad</h1>
      </div>
      <p className="notes-lede">Quick notes that are not tasks yet. A note becomes a task when you say so, and stays here marked with the task it became.</p>
      <NoteBox label="Add a note" />
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      {!notes.ok && (
        <p role="alert" className="alert">
          {notes.message}
        </p>
      )}
      {notes.ok && list.length === 0 && <p className="notes-empty">No notes yet. Write one above, or press Note on any page.</p>}
      {list.length > 0 && (
        <ul className="notes" aria-label="Notes, newest first">
          {list.map((note) => (
            <li key={note.id} className="note" data-made={note.item ? "true" : undefined}>
              <p className="note-body">{note.body}</p>
              <p className="note-meta">
                <span>{shortDateIn(note.created_at, zone)}</span>
                {note.item && (
                  <span className="note-made">
                    Made into a task: <AppLink href={`/items/${note.item.id}`}>{note.item.title}</AppLink>
                    {note.item.done ? " (done)" : ""}
                  </span>
                )}
              </p>
              <div className="note-actions">
                {!note.item && (
                  <form action={makeTaskAction.bind(null, note.id)} className="note-make">
                    <label>
                      <span>Where the task goes</span>
                      <select name="project" defaultValue="">
                        <option value="">Inbox</option>
                        {active.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="submit" className="btn btn-small">
                      Make task
                    </button>
                  </form>
                )}
                <details className="note-delete">
                  <summary>Delete</summary>
                  <form action={deleteNoteAction.bind(null, note.id)}>
                    <span>Delete this note for good?{note.item ? " The task stays." : ""}</span>
                    <button type="submit" className="btn btn-small btn-danger">
                      Delete note
                    </button>
                  </form>
                </details>
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.length === NOTES_SHOWN && <p className="notes-more">Showing the newest {NOTES_SHOWN} notes.</p>}
    </AppFrame>
  );
}
