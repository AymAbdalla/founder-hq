"use client";

import { useEffect, useRef } from "react";
import type { CardLink } from "@/lib/items/board";
import type { ItemState } from "@/lib/items/input";
import { FLOW_LABEL, type FlowStatus } from "@/lib/items/links";
import { AppLink } from "./app-link";

// One task as the side panel shows it: plain text the server worked out, plus its links.
// `done` on a link is its state right now (the caller reads it from the other card when it can).
export type PanelTask = {
  id: string;
  title: string;
  ref: string;
  status: FlowStatus;
  project: string | null;
  due: string;
  dueTone: string;
  priority: string | null;
  kind: string | null;
  waitsOn: CardLink[];
  holdsUp: CardLink[];
};

const MOVES: Record<FlowStatus, { to: ItemState; label: string }[]> = {
  waiting: [
    { to: "doing", label: "Start anyway" },
    { to: "done", label: "Mark done" },
  ],
  ready: [
    { to: "doing", label: "Start" },
    { to: "done", label: "Mark done" },
  ],
  doing: [
    { to: "done", label: "Mark done" },
    { to: "todo", label: "Back to To do" },
  ],
  done: [
    { to: "doing", label: "Back to Doing" },
    { to: "todo", label: "Back to To do" },
  ],
};

function Links({ id, title, empty, links }: { id: string; title: string; empty: string; links: CardLink[] }) {
  const open = links.filter((l) => !l.done).length;
  return (
    <section className="tp-links" aria-labelledby={id}>
      <h3 id={id}>
        {title} <span className="n">{open}</span>
      </h3>
      {links.length === 0 ? (
        <p className="tp-empty">{empty}</p>
      ) : (
        <ul>
          {links.map((l) => (
            <li key={l.id} data-done={l.done ? "" : undefined}>
              <AppLink href={`/items/${l.id}`}>{l.title}</AppLink>
              <span>{l.done ? "Done" : "Open"}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// The side panel the board and the calendar share (spec P55, P56): a task's details, what it
// waits on, what it holds up and its moves. "Open task" is a plain link to the task's own page.
export function TaskPanel({ task, onMove, onClose }: { task: PanelTask; onMove: (to: ItemState) => void; onClose: () => void }) {
  const root = useRef<HTMLElement>(null);
  // Focus goes into the panel when it opens or shows another task, so a keyboard or screen
  // reader user lands on it.
  useEffect(() => {
    root.current?.focus();
  }, [task.id]);
  // A move swaps the panel's buttons, which drops focus to the page; bring it back.
  useEffect(() => {
    if (document.activeElement === document.body) root.current?.focus();
  }, [task.status]);
  // Escape closes the panel wherever focus is.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const stillWaiting = task.waitsOn.filter((w) => !w.done).length;
  const meta = [task.project ?? "Inbox", task.priority ? `${task.priority} priority` : "", task.kind ?? ""].filter(Boolean);

  return (
    <aside
      ref={root}
      className="task-panel"
      aria-label={`Task details: ${task.title}`}
      tabIndex={-1}
    >
      <div className="tp-head">
        <span className="tp-status" data-s={task.status}>
          {FLOW_LABEL[task.status]}
        </span>
        <span className="ref">{task.ref}</span>
        <button type="button" className="link-btn tp-close" onClick={onClose} aria-label="Close task details">
          Close
        </button>
      </div>
      <p className="tp-title" role="heading" aria-level={2}>
        {task.title}
      </p>
      <p className="tp-meta">
        {meta.map((m) => (
          <span key={m}>{m}</span>
        ))}
        {task.due && <span className={task.dueTone ? `due ${task.dueTone}` : "due"}>{task.due}</span>}
      </p>
      {stillWaiting > 0 && task.status !== "done" && (
        <p className="tp-warn">
          {task.status === "doing" ? "Started, but still" : "Still"} waiting on {stillWaiting} {stillWaiting === 1 ? "task" : "tasks"} below.
          {task.status === "waiting" && " You can start it anyway."}
        </p>
      )}
      <div className="tp-moves" role="group" aria-label="Change state">
        {MOVES[task.status].map((m, i) => (
          <button key={m.to} type="button" className={i === 0 ? "btn btn-small btn-primary" : "btn btn-small"} onClick={() => onMove(m.to)}>
            {m.label}
          </button>
        ))}
      </div>
      <Links id="tp-waits" title="Waiting on" empty="Not waiting on anything." links={task.waitsOn} />
      <Links id="tp-holds" title="Holding up" empty="Nothing is waiting on this." links={task.holdsUp} />
      <p className="tp-open">
        <AppLink href={`/items/${task.id}`} className="btn btn-small">
          Open task
        </AppLink>
        <span className="muted small">Edit it, or add and remove links.</span>
      </p>
    </aside>
  );
}
