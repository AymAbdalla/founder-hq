"use client";

import { useState, useTransition } from "react";
import { setDoneAction } from "@/app/(hq)/items/actions";
import type { ProjectColor } from "@/lib/projects/colors";
import { AppLink } from "./app-link";
import { useFocusOn } from "./focus-timer";

const PRIORITY_WORD: Record<string, string> = { high: "High", medium: "Medium", low: "Low" };

// The Do next card at the top of Today: the one most urgent task, why it is first in words, and
// two buttons. Start focus opens the timer on it; Mark done saves it and the page redraws from
// the server with the next task. If the save fails the card stays and says so.
export function DoNext({
  id,
  title,
  why,
  priority,
  project,
}: {
  id: string;
  title: string;
  why: string;
  priority: string | null;
  project: { id: string; name: string; color: ProjectColor | null } | null;
}) {
  const focusOn = useFocusOn();
  const [problem, setProblem] = useState("");
  const [saving, startTransition] = useTransition();

  function markDone() {
    setProblem("");
    startTransition(async () => {
      try {
        const result = await setDoneAction(id, true);
        if (!result.ok) setProblem(`Not saved: ${result.message}`);
      } catch {
        setProblem("Not saved: HQ couldn't be reached. Try again when you're back online.");
      }
    });
  }

  return (
    <section className="next" aria-label="Do next">
      <div className="next-text">
        <p className="next-why">Do next · {why}</p>
        <p className="next-title">
          <AppLink href={`/items/${id}`}>{title}</AppLink>
        </p>
        <p className="next-meta">
          {project ? (
            <AppLink className="next-chip" href={`/projects/${project.id}`} data-pc={project.color ?? undefined}>
              <span className="pc-dot" aria-hidden="true" />
              {project.name}
            </AppLink>
          ) : (
            <span className="next-chip">No project</span>
          )}
          {priority && PRIORITY_WORD[priority] && (
            <span className="next-chip" data-level={priority}>
              {PRIORITY_WORD[priority]}
              <span className="sr-only"> priority</span>
            </span>
          )}
        </p>
        {problem && (
          <p role="alert" className="row-alert">
            {problem}
          </p>
        )}
      </div>
      <div className="next-acts">
        {focusOn && (
          <button type="button" className="btn btn-signal" aria-label={`Start focus on: ${title}`} onClick={() => focusOn({ id, title })}>
            Start focus
          </button>
        )}
        <button type="button" className="btn" aria-label={`Mark done: ${title}`} disabled={saving} onClick={markDone}>
          Mark done
        </button>
      </div>
    </section>
  );
}
