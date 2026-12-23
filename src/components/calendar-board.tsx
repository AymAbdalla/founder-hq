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
} from "@/app/(hq)/items/actions";
import {
  fullDateLabel,
  moveAnnouncement,
  shortDayLabel,
  splitCalendar,
  stepDate,
} from "@/lib/calendar";
import { CalendarBlock, type CalendarCard } from "./calendar-block";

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
    (current, move: { id: string; to: string }) =>
      current.map((c) => (c.id === move.id ? { ...c, date: move.to } : c)),
  );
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
  const [, startTransition] = useTransition();
  const refocus = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const { overdue, byDay } = useMemo(
    () => splitCalendar(shown, days, today),
    [shown, days, today],
  );
  const byId = useMemo(() => new Map(shown.map((c) => [c.id, c])), [shown]);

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

  function block(card: CalendarCard, late: boolean) {
    return (
      <CalendarBlock
        key={card.id}
        card={card}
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
    </div>
  );
}
