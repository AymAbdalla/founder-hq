"use client";

import { useActionState, useState } from "react";
import { importAction } from "@/app/(hq)/import/actions";
import { MAX_CHARS, MAX_LINES, safeFileName } from "@/lib/import/plan";
import { decodePlanBytes, EMPTY_IMPORT } from "@/lib/import/state";
import { AppLink } from "./app-link";
import type { PickerProject } from "./items";

const OFFLINE = "Not done: HQ couldn't be reached. Your text is still here. Try again when you're back online.";
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

// Plan slice 29. Give a plan (typed, pasted, or from a chosen file), pick where its unticked
// checkboxes go, look at the preview, then confirm. The text is only ever shown as plain text.
// The form is an ordinary form with a server action, so a file upload also works without
// JavaScript; with JavaScript the file is read here first so the text can be seen and edited.
export function ImportForm({ projects }: { projects: PickerProject[] }) {
  const [state, action, pending] = useActionState(importAction, EMPTY_IMPORT);
  const [text, setText] = useState(state.text);
  const [project, setProject] = useState(state.project);
  const [fileName, setFileName] = useState(state.fileName);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  // The preview and the problem belong to what was sent; once anything changes they are old.
  const sameAsSent = state.text === text && state.project === project;
  const preview = sameAsSent ? state.preview : null;
  const result = sameAsSent ? state.result : null;
  const problem = fileProblem ?? (offline ? OFFLINE : sameAsSent ? state.problem : null);

  async function readFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const read = decodePlanBytes(await file.arrayBuffer());
    // The text now lives in the box (and is sent from there), so the picker is emptied.
    input.value = "";
    if (!read.ok) {
      setFileProblem(read.message);
      return;
    }
    setFileProblem(null);
    setText(read.text);
    setFileName(safeFileName(file.name) ?? "");
  }

  const summary = result
    ? result.added > 0
      ? `Added ${plural(result.added, "item", "items")} to ${result.targetName}.${result.already > 0 ? ` ${result.already} ${result.already === 1 ? "was" : "were"} already there.` : ""}`
      : `Nothing new to add to ${result.targetName}.${result.already > 0 ? ` ${result.already} ${result.already === 1 ? "was" : "were"} already there.` : ""}`
    : preview
      ? `Preview for ${preview.targetName}: ${plural(preview.fresh.length, "new item", "new items")}, ${preview.existing.length} already imported, ${preview.ticked.length} ticked, ${preview.refused.length} refused. Nothing is saved yet.`
      : "";
  const repeatedNote = result && result.repeated > 0 ? ` ${plural(result.repeated, "repeated line", "repeated lines")} in the plan ${result.repeated === 1 ? "was" : "were"} skipped.` : "";

  return (
    <form
      action={action}
      className="import-form"
      aria-label="Import a plan"
      encType="multipart/form-data"
      onReset={(e) => e.preventDefault()}
      onSubmit={(e) => {
        const wentOffline = !navigator.onLine;
        setOffline(wentOffline);
        if (wentOffline) e.preventDefault();
      }}
      noValidate
    >
      <h2>1. Give the plan</h2>
      <div className="field">
        <label htmlFor="import-text">Plan text</label>
        <textarea
          id="import-text"
          name="text"
          className="import-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-describedby="import-count"
          placeholder="Paste a plan or spec here, or choose a file below."
          rows={12}
          spellCheck={false}
          autoComplete="off"
        />
        <p id="import-count" className={`import-count ${text.length > MAX_CHARS ? "over" : "muted"}`}>
          {text.length.toLocaleString("en-US")} of {MAX_CHARS.toLocaleString("en-US")} characters. At most {MAX_LINES} checkbox lines.
        </p>
      </div>
      <div className="field">
        <label htmlFor="import-file">Or choose a file (.md, .markdown or .txt)</label>
        <input
          id="import-file"
          name="file"
          type="file"
          className="import-file"
          accept=".md,.markdown,.txt,text/markdown,text/plain"
          onChange={(e) => void readFile(e.currentTarget)}
        />
        <p className="muted import-hint">A website can&apos;t read a file by its path, so pick it here. Its text appears above, where you can check it.</p>
      </div>
      <input type="hidden" name="fileName" value={fileName} />
      {fileName !== "" && (
        <p className="import-source">
          Source file: <strong>{fileName}</strong>{" "}
          <button type="button" className="text-link" onClick={() => setFileName("")}>
            Use “pasted text” instead
          </button>
        </p>
      )}

      <h2>2. Choose where</h2>
      <div className="field">
        <label htmlFor="import-project">Add the items to</label>
        <select id="import-project" name="project" className="import-select" value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">Inbox (no project)</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="form-actions">
        <button type="submit" name="intent" value="preview" className="btn" disabled={pending}>
          Preview
        </button>
      </div>

      {problem && (
        <div role="alert" className="form-alert import-alert">
          <p>{problem}</p>
        </div>
      )}

      <div role="status" className="import-status">
        {summary && (
          <p>
            {summary}
            {repeatedNote}{" "}
            {result && <AppLink href={result.href}>Open {result.targetName === "the Inbox" ? "the Inbox" : result.targetName}</AppLink>}
          </p>
        )}
      </div>

      {preview && (
        <section className="import-preview" aria-label="Preview">
          <h2>Preview</h2>
          {preview.fresh.length > 0 ? (
            <div className="form-actions">
              <button type="submit" name="intent" value="import" className="btn btn-primary" disabled={pending}>
                Import {plural(preview.fresh.length, "item", "items")}
              </button>
            </div>
          ) : (
            <p className="muted">Nothing new to import from this plan.</p>
          )}
          <PreviewList title="New items" lines={preview.fresh} empty="None." />
          <PreviewList title="Already imported (skipped)" lines={preview.existing} />
          <PreviewList title="Ticked in the plan (skipped)" lines={preview.ticked} />
          <PreviewList title="Repeated in this text (skipped)" lines={preview.repeated} />
          {preview.refused.length > 0 && (
            <div>
              <h3>Refused ({preview.refused.length})</h3>
              <ul className="import-list">
                {preview.refused.map((r) => (
                  <li key={r.line}>
                    <span className="import-line">Line {r.line}</span>
                    <span className="import-title">{r.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </form>
  );
}

function PreviewList({ title, lines, empty }: { title: string; lines: { line: number; title: string }[]; empty?: string }) {
  if (lines.length === 0 && !empty) return null;
  return (
    <div>
      <h3>
        {title} ({lines.length})
      </h3>
      {lines.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="import-list">
          {lines.map((l) => (
            <li key={l.line}>
              <span className="import-line">Line {l.line}</span>
              <span className="import-title">{l.title}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
