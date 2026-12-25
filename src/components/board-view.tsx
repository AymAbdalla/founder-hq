"use client";

import { useEffect, useOptimistic, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { moveItemStateAction, moveItemStateFormAction } from "@/app/(hq)/items/actions";
import { arrowTarget, boardFlow, boardProgress, doneShown, moveAnnouncement, stateForColumn, type FlowCard } from "@/lib/items/board";
import { ITEM_STATES, STATE_LABEL, type ItemState } from "@/lib/items/input";
import { FLOW_LABEL, FLOW_STATUSES, linkWords, type FlowStatus } from "@/lib/items/links";
import { AppLink } from "./app-link";
import { TaskPanel } from "./task-panel";
import { useRefreshOnReturn } from "./use-refresh-on-return";

// One card, as plain text the server worked out (so no database types reach the browser).
export type BoardCard = FlowCard & {
  title: string;
  ref: string;
  project: string | null;
  projectColor: string | null;
  due: string;
  dueTone: string;
  priority: string | null;
  kind: string | null;
};

const OFFLINE = "HQ couldn't be reached. Try again when you're back online.";
const COLUMN_NOTE: Partial<Record<FlowStatus, string>> = { done: "last 7 days" };
const EMPTY: Record<FlowStatus, string> = {
  waiting: "Nothing is waiting on another task.",
  ready: "Nothing ready. Cards you can start show here.",
  doing: "Nothing in progress. Move a card here when you start it.",
  done: "Nothing finished in the last 7 days.",
};

// The board (spec P55): four columns. Waiting and Ready are the To do cards, sorted by HQ from
// their links. A card moves four independent ways: its Move to buttons (touch, keyboard, screen
// reader), the Left and Right arrow keys while the card or one of its buttons has focus,
// dragging with a mouse, and the State field on the item page. A move shows at once, is saved
// by a server action, and goes back with a plain-words alert if the save fails (spec P48).
// Every move is announced in words. Choosing a card's title opens the side panel.
export function BoardView({ cards }: { cards: BoardCard[] }) {
  const [shown, place] = useOptimistic(cards, (current, move: { id: string; to: ItemState; at: number }) =>
    current.map((c) => (c.id === move.id ? { ...c, state: move.to, doneRank: move.to === "done" ? move.at : c.doneRank, old: false } : c)),
  );
  const [problem, setProblem] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<FlowStatus | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  // On a phone one column shows at a time; this is the one.
  const [tab, setTab] = useState<FlowStatus>("ready");
  // False on the server and while the page hydrates, true once the browser code is running.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  // True from a move until the server has answered it: the board says Saving meanwhile.
  const [saving, startTransition] = useTransition();
  useRefreshOnReturn(saving);
  const refocus = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const flow = boardFlow(shown);
  const byId = new Map(shown.map((c) => [c.id, c]));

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

  function move(card: BoardCard, to: ItemState, focusCard = true) {
    if (card.state === to) return;
    const from = flow.status(card.id) ?? "ready";
    // Where the card will land: To do becomes Waiting or Ready from its links.
    const stillWaiting = flow.waitingOn(card.id).length;
    const landed: FlowStatus = to === "todo" ? (stillWaiting > 0 ? "waiting" : "ready") : to;
    setProblem("");
    setAnnouncement(moveAnnouncement(card.title, landed, to === "done" ? 0 : stillWaiting));
    if (focusCard) refocus.current = card.id;
    setTab((current) => (current === from ? landed : current));
    startTransition(async () => {
      place({ id: card.id, to, at: Date.now() });
      try {
        const result = await moveItemStateAction(card.id, to);
        if (!result.ok) failed(card, from, result.message);
      } catch {
        failed(card, from, OFFLINE);
      }
    });
  }

  function failed(card: BoardCard, from: FlowStatus, message: string) {
    setAnnouncement("");
    setTab(from);
    setProblem(`Not saved: “${card.title}” is back in ${FLOW_LABEL[from]}. ${message}`);
  }

  function key(e: React.KeyboardEvent, card: BoardCard) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const next = arrowTarget(flow.status(card.id) ?? "ready", step);
    if (next) move(card, next);
  }

  function closePanel() {
    const id = openId;
    setOpenId(null);
    if (id) root.current?.querySelector<HTMLElement>(`[data-card="${id}"] .board-title`)?.focus();
  }

  const settle = () => {
    setDragging(null);
    setOver(null);
  };
  const progress = boardProgress(flow.columns);
  const total = progress.done + progress.doing + progress.ready + progress.waiting;
  const done = doneShown(flow.columns.done);
  const counts: Record<FlowStatus, number> = { waiting: progress.waiting, ready: progress.ready, doing: progress.doing, done: progress.done };
  const opened = openId ? byId.get(openId) : undefined;
  // In the panel a link's "done" is the other card's state right now.
  const live = (links: BoardCard["waitsOn"]) => links.map((l) => ({ ...l, done: byId.has(l.id) ? byId.get(l.id)?.state === "done" : l.done }));

  const renderCard = (card: BoardCard) => {
    const words = card.state === "done" ? [] : linkWords({ waitingOn: flow.waitingOn(card.id).length, holdingUp: flow.holdingUp(card.id).length });
    return (
      <li
        key={card.id}
        className="board-card"
        data-card={card.id}
        data-open={openId === card.id ? "true" : undefined}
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
        <AppLink
          className="board-title"
          href={`/items/${card.id}`}
          aria-haspopup="dialog"
          onClick={(e) => {
            // A plain click opens the side panel. With a modifier key, or before the page's
            // code has loaded, the link goes to the task's own page.
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            setOpenId(card.id);
          }}
        >
          {card.title}
        </AppLink>
        <p className="board-meta">
          {card.project && (
            <span className="board-proj">
              {card.projectColor && <span className="pc-dot" data-pc={card.projectColor} aria-hidden="true" />}
              {card.project}
            </span>
          )}
          {card.priority && <span>{card.priority} priority</span>}
          {card.due && <span className={card.dueTone ? `due ${card.dueTone}` : "due"}>{card.due}</span>}
          {card.kind && <span>{card.kind}</span>}
          {words.map((w) => (
            <span key={w} className={w.startsWith("Waiting") ? "board-waits" : "board-holds"}>
              {w}
            </span>
          ))}
        </p>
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
    );
  };

  return (
    <div ref={root} className="board-root" data-panel={opened ? "open" : undefined}>
      <div className="board-progress" role="group" aria-label="Progress">
        {total > 0 && (
          <svg className="board-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            {(["done", "doing", "ready", "waiting"] as const).reduce<{ at: number; rects: React.ReactNode[] }>(
              (acc, s) => {
                const w = (counts[s] / total) * 100;
                if (w > 0) acc.rects.push(<rect key={s} data-s={s} x={acc.at} y={0} width={Math.max(0, w - 0.4)} height={8} />);
                return { at: acc.at + w, rects: acc.rects };
              },
              { at: 0, rects: [] },
            ).rects}
          </svg>
        )}
        <p className="board-progress-words">
          <span data-s="done">{progress.done} done this week</span>
          <span data-s="doing">{progress.doing} doing</span>
          <span data-s="ready">{progress.ready} ready</span>
          <span data-s="waiting">{progress.waiting} waiting</span>
        </p>
      </div>
      <p role="status" className="board-status" data-warn={announcement.includes("still waits") ? "true" : undefined}>
        {announcement}
        {saving && (
          <span className="board-saving" aria-hidden="true">
            Saving
          </span>
        )}
      </p>
      {problem && (
        <p role="alert" className="board-alert">
          {problem}
        </p>
      )}
      <div className="board-tabs" role="group" aria-label="Column to show">
        {FLOW_STATUSES.map((s) => (
          <button key={s} type="button" aria-pressed={tab === s} onClick={() => setTab(s)}>
            {FLOW_LABEL[s]} <span className="n">{counts[s]}</span>
          </button>
        ))}
      </div>
      <div className="board" data-tab={hydrated ? tab : undefined}>
        {FLOW_STATUSES.map((status) => {
          const list = status === "done" ? done.first : flow.columns[status];
          const headId = `board-${status}`;
          const label = FLOW_LABEL[status];
          return (
            <section
              key={status}
              aria-labelledby={headId}
              className="board-col"
              data-col={status}
              data-over={over === status && dragging ? "true" : undefined}
              onDragOver={(e) => {
                if (!dragging) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (over !== status) setOver(status);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null) && over === status) setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const card = dragging ? byId.get(dragging) : undefined;
                settle();
                if (card) move(card, stateForColumn(status));
              }}
            >
              <h2 id={headId} className="board-head">
                {label}
                {COLUMN_NOTE[status] && <span className="board-note"> · {COLUMN_NOTE[status]}</span>} <span className="n">{counts[status]}</span>
              </h2>
              <div className="board-scroll">
                {dragging && (
                  <p className="board-drop" aria-hidden="true">
                    Drop here to move to {status === "waiting" || status === "ready" ? "To do" : label}
                  </p>
                )}
                {list.length === 0 ? (
                  <p className="board-empty">{EMPTY[status]}</p>
                ) : (
                  <ul className="board-cards" aria-label={`${label} cards`}>
                    {list.map(renderCard)}
                  </ul>
                )}
                {status === "done" && done.older.length > 0 && (
                  <details className="board-older">
                    <summary>
                      Show {done.older.length} older <span className="board-note">up to 14 days</span>
                    </summary>
                    <ul className="board-cards" aria-label="Older Done cards">
                      {done.older.map(renderCard)}
                    </ul>
                  </details>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <details className="board-help">
        <summary>How to move a card</summary>
        <p>
          Use its Move to buttons, the Left and Right arrow keys while a card or its buttons has focus, or drag it with a mouse. Waiting and Ready are both To do: HQ puts a card under Waiting while a task it waits on is still open.
        </p>
      </details>
      {opened && (
        <TaskPanel
          task={{
            id: opened.id,
            title: opened.title,
            ref: opened.ref,
            status: flow.status(opened.id) ?? "ready",
            project: opened.project,
            due: opened.due,
            dueTone: opened.dueTone,
            priority: opened.priority,
            kind: opened.kind,
            waitsOn: live(opened.waitsOn),
            holdsUp: live(opened.holdsUp),
          }}
          onMove={(to) => move(opened, to, false)}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
