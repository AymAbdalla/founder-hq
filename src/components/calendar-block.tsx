"use client";

import { useRef } from "react";
import { MAX_DATE, MIN_DATE, dueOnLabel, shortDayLabel, stepDate } from "@/lib/calendar";
import type { CardLink } from "@/lib/items/board";
import type { ItemState } from "@/lib/items/input";
import { FLOW_LABEL, type FlowStatus } from "@/lib/items/links";
import type { ProjectColor } from "@/lib/projects/colors";
import { AppLink } from "./app-link";

// One task, as plain text the server worked out (so no database types reach the browser).
export type CalendarCard = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  done: boolean;
  // The stored state, the reference and the links, for the state word and the side panel.
  state: ItemState;
  ref: string;
  waitsOn: CardLink[];
  holdsUp: CardLink[];
  priority: "high" | "medium" | "low" | null;
  project: string | null;
  color: ProjectColor | null;
  reminder: boolean;
};

const PRIORITY_WORD = { high: "High", medium: "Medium", low: "Low" } as const;

type BlockProps = {
  card: CalendarCard;
  // Waiting, Ready, Doing or Done, worked out from the state and the links.
  status: FlowStatus;
  onOpen: (id: string) => void;
  today: string;
  days: string[];
  late: boolean;
  dragging: boolean;
  hydrated: boolean;
  formAction: (id: string, date: string | FormData) => Promise<void>;
  onMove: (card: CalendarCard, to: string) => void;
  onBadDate: () => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
};

// A task on the calendar: a colour bar for its project, the title (it opens the side panel, and
// is a link to the task), the project's name, the priority as a shape and a word, the time, its
// state in words (Waiting, Ready, Doing or Done) and, when late, the old due date in words. "Move" opens a panel of buttons, so a move never depends on dragging. Before the
// browser code loads, each button is a plain form that saves through the server.
export function CalendarBlock({ card, status, onOpen, today, days, late, dragging, hydrated, formAction, onMove, onBadDate, onDragStart, onDragEnd, onKeyDown }: BlockProps) {
  const panel = useRef<HTMLDetailsElement>(null);
  const before = stepDate(card.date, -1);
  const after = stepDate(card.date, 1);
  const quick = [
    ...(before ? [{ label: "Day before", to: before }] : []),
    ...(after ? [{ label: "Day after", to: after }] : []),
    ...days.filter((d) => d !== card.date).map((d) => ({ label: shortDayLabel(d), to: d })),
  ];

  function closePanel() {
    const open = panel.current;
    if (!open?.open) return;
    open.open = false;
    open.querySelector("summary")?.focus();
  }

  return (
    <li
      className="cal-block"
      data-card={card.id}
      data-pc={card.color ?? undefined}
      data-done={card.done || undefined}
      data-dragging={dragging || undefined}
      tabIndex={-1}
      draggable
      onKeyDown={onKeyDown}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", card.id);
        onDragStart(card.id);
      }}
      onDragEnd={onDragEnd}
    >
      <span className="cal-stripe" aria-hidden="true" />
      <AppLink
        className="cal-title"
        href={`/items/${card.id}`}
        aria-haspopup="dialog"
        onClick={(e) => {
          // A plain click opens the side panel (the same one as the board). With a modifier
          // key, or before the page's code has loaded, the link goes to the task's own page.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onOpen(card.id);
        }}
      >
        {card.title}
      </AppLink>
      <p className="cal-meta">
        <span className="cal-project">{card.project ?? "No project"}</span>
        {card.priority && (
          <span className="cal-prio" data-priority={card.priority}>
            <span className="cal-shape" aria-hidden="true" />
            {PRIORITY_WORD[card.priority]}
          </span>
        )}
        {card.time && <span className="cal-time">{card.time}</span>}
        {card.reminder && <span className="cal-tag">Reminder</span>}
        {card.done ? (
          <span className="cal-done">Done</span>
        ) : (
          <span className="cal-state" data-s={status}>
            {FLOW_LABEL[status]}
          </span>
        )}
        {late && <span className="cal-due">{dueOnLabel(card.date, today)}</span>}
      </p>
      <details
        className="cal-move"
        ref={panel}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            closePanel();
          }
        }}
      >
        <summary aria-label={`Move ${card.title}`}>Move</summary>
        <div className="cal-panel" role="group" aria-label={`Move ${card.title} to`}>
          <div className="cal-quick">
            {quick.map((q) => (
              <form
                key={q.to}
                action={hydrated ? undefined : formAction.bind(null, card.id, q.to)}
                onSubmit={(e) => {
                  e.preventDefault();
                  onMove(card, q.to);
                }}
              >
                <button type="submit" className="cal-btn">
                  {q.label}
                </button>
              </form>
            ))}
          </div>
          <form
            className="cal-any"
            action={hydrated ? undefined : formAction.bind(null, card.id)}
            onSubmit={(e) => {
              e.preventDefault();
              const value = new FormData(e.currentTarget).get("date");
              if (typeof value !== "string" || value < MIN_DATE || value > MAX_DATE) return onBadDate();
              onMove(card, value);
            }}
          >
            <label>
              <span>Another day</span>
              <input type="date" name="date" required min={MIN_DATE} max={MAX_DATE} />
            </label>
            <button type="submit" className="cal-btn">
              Move
            </button>
          </form>
        </div>
      </details>
    </li>
  );
}
