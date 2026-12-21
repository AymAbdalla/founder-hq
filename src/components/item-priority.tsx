"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setPriorityAction } from "@/app/(hq)/items/actions";
import { NO_PRIORITY, PRIORITIES, PRIORITY_LABEL, type Priority } from "@/lib/items/input";

// The priority control on an open item row (spec P51). A word chip shows the level; the
// browser's own drop-down lies over it, so phones open their normal picker and keyboards and
// screen readers work as usual. It changes at once, saves, and the page redraws from the
// server. If the save fails it goes back and says so (spec P48).
export function ItemPriority({ id, title, priority }: { id: string; title: string; priority: Priority | null }) {
  const [level, setLevel] = useOptimistic<Priority | "">(priority ?? "");
  const [problem, setProblem] = useState("");
  const [, startTransition] = useTransition();

  function change(next: Priority | "") {
    setProblem("");
    startTransition(async () => {
      setLevel(next);
      try {
        const result = await setPriorityAction(id, next);
        if (!result.ok) setProblem(`Not saved: ${result.message}`);
      } catch {
        setProblem("Not saved: HQ couldn't be reached. Try again when you're back online.");
      }
    });
  }

  return (
    <>
      <span className="prio" data-level={level || "none"}>
        <select aria-label={`Priority: ${title}`} value={level} onChange={(e) => change(e.target.value as Priority | "")}>
          <option value="">{NO_PRIORITY}</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
        <span className="prio-chip" aria-hidden="true">
          {level ? PRIORITY_LABEL[level] : "Priority"}
        </span>
      </span>
      {problem && (
        <span role="alert" className="row-alert">
          {problem}
        </span>
      )}
    </>
  );
}
