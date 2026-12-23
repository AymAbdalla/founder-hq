"use client";

import { CALENDAR_VIEWS, VIEW_COOKIE, VIEW_LABEL, calendarHref, type CalendarView } from "@/lib/calendar";
import { AppLink } from "./app-link";

function saveChoice(view: CalendarView) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${VIEW_COOKIE}=${view}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

// "3 days | Week". Each is a plain link (so it works before the script loads, and the address
// always says which view is shown). A click also remembers the choice on this device in a
// cookie, like the sort order, so the next visit to /calendar opens on it.
export function CalendarViewSwitch({ view, date }: { view: CalendarView; date: string }) {
  return (
    <nav className="cal-modes" aria-label="3 days or week">
      {CALENDAR_VIEWS.map((choice) => (
        <AppLink key={choice} href={calendarHref(choice, date)} aria-current={choice === view ? "page" : undefined} onClick={() => saveChoice(choice)}>
          {VIEW_LABEL[choice]}
        </AppLink>
      ))}
    </nav>
  );
}
