"use client";

import { useEffect, useOptimistic, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { moveItemStateAction, moveItemStateFormAction } from "@/app/(hq)/items/actions";
import { groupByState, stateAnnouncement } from "@/lib/items/board";
import { ITEM_STATES, STATE_LABEL, type ItemState } from "@/lib/items/input";
import { AppLink } from "./app-link";
import { Icon } from "./icons";

// One card, as plain text the server worked out (so no database types reach the browser).
export type BoardCard = {
  id: string;
  title: string;
  state: ItemState;
  project: string | null;
  due: string;
  dueTone: string;
  priority: string | null;
  kind: string | null;
  waitingOn: string | null;
};

const OFFLINE = "HQ couldn't be reached. Try again when you're back online.";
const COLUMN_NOTE: Partial<Record<ItemState, string>> = { done: "last 14 days" };
const EMPTY: Record<ItemState, string> = {
  todo: "Nothing to do. Cards you haven't started show here.",
  doing: "Nothing in progress. Move a card here when you start it.",
  done: "Nothing finished in the last 14 days.",
};

// The board: three columns by state. A card moves four independent ways: its Move to buttons
// (touch, keyboard, screen reader), the Left and Right arrow keys while the card or one of its
// buttons has focus, dragging with a mouse, and the State field on the item page. A move shows
// at once, is saved by a server action, and goes back with a plain-words alert if the save fails
// (spec P48). Every move is announced in words.
export function BoardView({ cards }: { cards: BoardCard[] }) {
  const [shown, place] = useOptimistic(cards, (current, move: { id: string; to: ItemState }) =>
    current.map((c) => (c.id === move.id ? { ...c, state: move.to } : c)),
  );
  const [problem, setProblem] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<ItemState | null>(null);
  // False on the server and while the page hydrates, true once the browser code is running.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [, startTransition] = useTransition();
  const refocus = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // Until `hydrated` is true the Move to buttons are plain forms that save through the server;
  // afterwards the browser code takes over.
  // A card that moved is a new element in its new column, so focus goes back to it there.
  useEffect(() => {
    const id = refocus.current;
    if (!id) return;
    const card = root.current?.querySelector<HTMLElement>(`[data-card="${id}"]`);
    if (card) {
      refocus.current = null;
      card.focus();
    }
  }, [shown]);

  function move(card: BoardCard, to: ItemState) {
    if (card.state === to) return;
    setProblem("");
    setAnnouncement(stateAnnouncement(card.title, to));
    refocus.current = card.id;
    startTransition(async () => {
      place({ id: card.id, to });
      try {
        const result = await moveItemStateAction(card.id, to);
        if (!result.ok) failed(card, result.message);
      } catch {
        failed(card, OFFLINE);
      }
    });
  }

  function failed(card: BoardCard, message: string) {
    setAnnouncement("");
    setProblem(`Not saved: “${card.title}” is back in ${STATE_LABEL[card.state]}. ${message}`);
  }

  function key(e: React.KeyboardEvent, card: BoardCard) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    const next = ITEM_STATES[ITEM_STATES.indexOf(card.state) + step];
    e.preventDefault();
    if (next) move(card, next);
  }

  const columns = groupByState(shown);
  const byId = new Map(shown.map((c) => [c.id, c]));
  const settle = () => {
    setDragging(null);
    setOver(null);
  };

  return (
    <div ref={root}>
      <p className="board-help">
        Move a card with its Move to buttons, with the Left and Right arrow keys while a card or its buttons has focus, or by dragging it with a mouse.
      </p>
      <p role="status" className="board-status">
        {announcement}
      </p>
      {problem && (
        <p role="alert" className="board-alert">
          {problem}
        </p>
      )}
      <div className="board">
        {ITEM_STATES.map((state) => {
          const list = columns[state];
          const headId = `board-${state}`;
          return (
            <section
              key={state}
              aria-labelledby={headId}
              className="board-col"
              data-state={state}
              data-over={over === state && dragging ? "true" : undefined}
              onDragOver={(e) => {
                if (!dragging) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (over !== state) setOver(state);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null) && over === state) setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const card = dragging ? byId.get(dragging) : undefined;
                settle();
                if (card) move(card, state);
              }}
            >
              <h2 id={headId} className="board-head">
                {STATE_LABEL[state]}
                {COLUMN_NOTE[state] && <span className="board-note"> · {COLUMN_NOTE[state]}</span>} <span className="n">{list.length}</span>
              </h2>
              {dragging && (
                <p className="board-drop" aria-hidden="true">
                  Drop here to move to {STATE_LABEL[state]}
                </p>
              )}
              {list.length === 0 ? (
                <p className="board-empty">{EMPTY[state]}</p>
              ) : (
                <ul className="board-cards" aria-label={`${STATE_LABEL[state]} cards`}>
                  {list.map((card) => (
                    <li
                      key={card.id}
                      className="board-card"
                      data-card={card.id}
                      data-dragging={dragging === card.id ? "true" : undefined}
                      tabIndex={-1}
                      draggable
                      onKeyDown={(e) => key(e, card)}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", card.id);
                        setDragging(card.id);
                      }}
                      onDragEnd={settle}
                    >
                      <AppLink className="board-title" href={`/items/${card.id}`}>
                        {card.title}
                      </AppLink>
                      <p className="board-meta">
                        {card.project && <span>{card.project}</span>}
                        {card.due && <span className={card.dueTone ? `due ${card.dueTone}` : "due"}>{card.due}</span>}
                        {card.priority && <span>{card.priority} priority</span>}
                        {card.kind && <span>{card.kind}</span>}
                      </p>
                      {card.waitingOn && (
                        <p className="board-waiting">
                          <Icon name="wait" />
                          Waiting on: {card.waitingOn}
                        </p>
                      )}
                      <div className="board-move" role="group" aria-label={`Move “${card.title}” to`}>
                        <span className="board-move-label" aria-hidden="true">
                          Move to
                        </span>
                        {ITEM_STATES.filter((s) => s !== card.state).map((to) => (
                          <form
                            key={to}
                            action={hydrated ? undefined : moveItemStateFormAction.bind(null, card.id, to)}
                            onSubmit={(e) => {
                              e.preventDefault();
                              move(card, to);
                            }}
                          >
                            <button type="submit" className="board-move-btn" aria-label={`Move “${card.title}” to ${STATE_LABEL[to]}`}>
                              {STATE_LABEL[to]}
                            </button>
                          </form>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
