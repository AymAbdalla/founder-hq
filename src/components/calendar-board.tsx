"use client";

import {
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import {
  moveItemDateAction,
  moveItemDateFormAction,
  moveItemStateAction,
} from "@/app/(hq)/items/actions";
import { boardFlow, moveAnnouncement as stateAnnouncement } from "@/lib/items/board";
import type { ItemState } from "@/lib/items/input";
import { FLOW_LABEL, type FlowStatus } from "@/lib/items/links";
import {
  fullDateLabel,
  moveAnnouncement,
  shortDayLabel,
  splitCalendar,
  stepDate,
} from "@/lib/calendar";
import { CalendarBlock, type CalendarCard } from "./calendar-block";
import { TaskPanel } from "./task-panel";
import { useRefreshOnReturn } from "./use-refresh-on-return";

const PRIORITY_WORD = { high: "High", medium: "Medium", low: "Low" } as const;

const OFFLINE = "HQ couldn't be reached. Try again when you're back online.";
const BAD_DATE = "Choose a real date between 1970 and 2100.";
// The Overdue group stays open while it is short, and folds to its count when it is long.
const OVERDUE_OPEN_MAX = 5;

// The days and the Overdue group. A task moves to another day three independent ways: dragging
// it onto a day with a mouse, its Move panel (buttons, so touch and screen readers never need
// dragging), and the Left and Right arrow keys while it or one of its buttons has focus. A move
// shows at once, is saved by a server action, goes back with a plain-words alert if the save
// fails, and is announced in words. Only the due date is saved; the time stays.
export function CalendarBoard({
  cards,
  days,
  today,
}: {
  cards: CalendarCard[];
  days: string[];
  today: string;
}) {
  const [shown, place] = useOptimistic(
    cards,
    (current, move: { id: string; to: string } | { id: string; state: ItemState }) =>
      current.map((c) => {
        if (c.id !== move.id) return c;
        return "state" in move ? { ...c, state: move.state, done: move.state === "done" } : { ...c, date: move.to };
      }),
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  // False on the server and while the page hydrates, true once the browser code is running.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [saving, startTransition] = useTransition();
  useRefreshOnReturn(saving);
  const refocus = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const { overdue, byDay } = useMemo(
    () => splitCalendar(shown, days, today),
    [shown, days, today],
  );
  const byId = useMemo(() => new Map(shown.map((c) => [c.id, c])), [shown]);
  // Waiting, Ready, Doing or Done for each task, read the same way the board reads it.
  const flow = useMemo(() => boardFlow(shown.map((c) => ({ ...c, doneRank: 0, old: false }))), [shown]);
  const statusOf = (id: string): FlowStatus => flow.status(id) ?? "ready";

  // A task that moved is a new element in its new place, so focus goes back to it there.
  useEffect(() => {
    const id = refocus.current;
    if (!id) return;
    const block = root.current?.querySelector<HTMLElement>(
      `[data-card="${id}"]`,
    );
    if (block) {
      refocus.current = null;
      block.focus();
    }
  }, [shown]);

  function move(card: CalendarCard, to: string) {
    if (card.date === to) return;
    setProblem("");
    const stays = days.includes(to) || (!card.done && to < today);
    setAnnouncement(
      moveAnnouncement(card.title, to) +
        (stays ? "" : ". It is outside the days shown."),
    );
    if (stays) refocus.current = card.id;
    else {
      refocus.current = null;
      root.current?.focus();
    }
    startTransition(async () => {
      place({ id: card.id, to });
      try {
        const result = await moveItemDateAction(card.id, to);
        if (!result.ok) failed(card, result.message);
      } catch {
        failed(card, OFFLINE);
      }
    });
  }

  function failed(card: CalendarCard, message: string) {
    setAnnouncement("");
    setProblem(
      `Not saved: ${card.title} is back on ${fullDateLabel(card.date)}. ${message}`,
    );
  }

  // The side panel's moves: the same save as the board's, so the board shows the change the
  // next time it is opened.
  function setState(card: CalendarCard, to: ItemState) {
    if (card.state === to) return;
    const from = statusOf(card.id);
    const stillWaiting = flow.waitingOn(card.id).length;
    const landed: FlowStatus = to === "todo" ? (stillWaiting > 0 ? "waiting" : "ready") : to;
    setProblem("");
    setAnnouncement(stateAnnouncement(card.title, landed, to === "done" ? 0 : stillWaiting));
    startTransition(async () => {
      place({ id: card.id, state: to });
      const back = (message: string) => {
        setAnnouncement("");
        setProblem(`Not saved: ${card.title} is back in ${FLOW_LABEL[from]}. ${message}`);
      };
      try {
        const result = await moveItemStateAction(card.id, to);
        if (!result.ok) back(result.message);
      } catch {
        back(OFFLINE);
      }
    });
  }

  function closePanel() {
    const id = openId;
    setOpenId(null);
    if (id) root.current?.querySelector<HTMLElement>(`[data-card="${id}"] .cal-title`)?.focus();
  }

  function key(e: React.KeyboardEvent, card: CalendarCard) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    // Arrow keys inside the Move panel belong to its date field and buttons.
    if (e.target instanceof Element && e.target.closest(".cal-panel")) return;
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const next = stepDate(card.date, step);
    if (next) move(card, next);
  }

  const settle = () => {
    setDragging(null);
    setOver(null);
  };
  const opened = openId ? byId.get(openId) : undefined;
  // In the panel a link's "done" is the other task's state right now, when it is on screen.
  const live = (links: CalendarCard["waitsOn"]) => links.map((l) => ({ ...l, done: byId.has(l.id) ? byId.get(l.id)?.state === "done" : l.done }));

  function block(card: CalendarCard, late: boolean) {
    return (
      <CalendarBlock
        key={card.id}
        card={card}
        status={statusOf(card.id)}
        onOpen={setOpenId}
        onKeyDown={(e) => key(e, card)}
        today={today}
        days={days}
        late={late}
        dragging={dragging === card.id}
        hydrated={hydrated}
        formAction={moveItemDateFormAction}
        onMove={move}
        onBadDate={() => setProblem(BAD_DATE)}
        onDragStart={setDragging}
        onDragEnd={settle}
      />
    );
  }

  return (
    <div ref={root} tabIndex={-1} className="cal-root">
      <p className="cal-help">
        Move a task to another day: drag it, press its Move button, or press the
        Left or Right arrow key while it has focus.
      </p>
      <p role="status" className="cal-status">
        {announcement}
      </p>
      {problem && (
        <p role="alert" className="alert">
          {problem}
        </p>
      )}
      {overdue.length > 0 && (
        <section className="cal-overdue" aria-label="Overdue">
          <details open={overdue.length <= OVERDUE_OPEN_MAX}>
            <summary>
              <span className="cal-overdue-word">Overdue</span>
              <span className="cal-count">
                {overdue.length}
                <span className="sr-only">
                  {" "}
                  {overdue.length === 1 ? "task" : "tasks"}
                </span>
              </span>
            </summary>
            <ul className="cal-blocks">{overdue.map((c) => block(c, true))}</ul>
          </details>
        </section>
      )}
      <div className="cal-days" data-days={days.length}>
        {days.map((day) => {
          const list = byDay.get(day) ?? [];
          const id = `cal-day-${day}`;
          const isToday = day === today;
          return (
            <section
              key={day}
              className="cal-day"
              data-date={day}
              data-today={isToday || undefined}
              data-over={over === day && dragging ? "true" : undefined}
              aria-labelledby={id}
              aria-current={isToday ? "date" : undefined}
              onDragOver={(e) => {
                if (!dragging) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (over !== day) setOver(day);
              }}
              onDragLeave={(e) => {
                if (
                  !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                  over === day
                )
                  setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const card = dragging ? byId.get(dragging) : undefined;
                settle();
                if (card) move(card, day);
              }}
            >
              <h3 id={id}>
                <span aria-hidden="true">{shortDayLabel(day)}</span>
                <span className="sr-only">{fullDateLabel(day)}</span>
                {isToday && <span className="cal-today-tag">Today</span>}
              </h3>
              {list.length > 0 ? (
                <ul className="cal-blocks">
                  {list.map((c) => block(c, false))}
                </ul>
              ) : (
                <p className="cal-none">Nothing due</p>
              )}
            </section>
          );
        })}
      </div>
      {opened && (
        <TaskPanel
          task={{
            id: opened.id,
            title: opened.title,
            ref: opened.ref,
            status: statusOf(opened.id),
            project: opened.project,
            due: [fullDateLabel(opened.date), opened.time ?? ""].filter(Boolean).join(" · "),
            dueTone: "",
            priority: opened.priority ? PRIORITY_WORD[opened.priority] : null,
            kind: opened.reminder ? "Reminder" : null,
            waitsOn: live(opened.waitsOn),
            holdsUp: live(opened.holdsUp),
          }}
          onMove={(to) => setState(opened, to)}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
