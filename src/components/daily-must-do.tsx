"use client";

import { useOptimistic, useState, useTransition } from "react";
import { tickAction } from "@/app/(hq)/daily/actions";
import { AREA_LABEL, linkHost, type Area } from "@/lib/daily/input";
import { Icon } from "./icons";

// One must-do on a checklist: a checkbox that turns green at once, saves, and the page redraws
// from the server. If the save fails it turns back and says so. The link, when there is one,
// is a normal link that opens in a new tab and shows only the host name.
export function DailyMustDo({
  id,
  title,
  area,
  link,
  day,
  done,
}: {
  id: string;
  title: string;
  area: Area | null;
  link: string | null;
  day: string;
  done: boolean;
}) {
  const [checked, setChecked] = useOptimistic(done);
  const [problem, setProblem] = useState("");
  const [, startTransition] = useTransition();
  const host = linkHost(link);

  function change(next: boolean) {
    setProblem("");
    startTransition(async () => {
      setChecked(next);
      try {
        const result = await tickAction(id, day, next);
        if (!result.ok) setProblem(`Not saved: ${result.message}`);
      } catch {
        setProblem("Not saved: HQ couldn't be reached. Try again when you're back online.");
      }
    });
  }

  return (
    <li className="dmd" data-done={checked ? "" : undefined}>
      <label className="dmd-check">
        <span className="check">
          <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />
          <span>
            <Icon name="tick" />
          </span>
        </span>
        <span className="dmd-title">{title}</span>
        <span className="sr-only">{checked ? " (done)" : " (not done)"}</span>
      </label>
      {area && <span className="dmd-area">{AREA_LABEL[area]}</span>}
      {link && host && (
        <a className="dmd-link" href={link} target="_blank" rel="noopener noreferrer">
          {host}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
      {problem && (
        <span role="alert" className="row-alert dmd-alert">
          {problem}
        </span>
      )}
    </li>
  );
}
