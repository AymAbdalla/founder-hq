import { calendarHref, periodLabel, shiftPeriod, type CalendarView } from "@/lib/calendar";
import { AppLink } from "./app-link";
import { CalendarViewSwitch } from "./calendar-view-switch";

// The bar above the days: Previous / Today / Next, the period in words, and the 3 days / Week
// pair. Plain links, so every state of the page has its own address and none needs JavaScript.
export function PeriodBar({ view, date }: { view: CalendarView; date: string }) {
  const noun = view === "week" ? "week" : "3 days";
  return (
    <div className="cal-bar">
      <nav className="cal-steps" aria-label="Period">
        <AppLink href={calendarHref(view, shiftPeriod(view, date, -1))}>
          Previous<span className="sr-only"> {noun}</span>
        </AppLink>
        <AppLink href={calendarHref(view)}>Today</AppLink>
        <AppLink href={calendarHref(view, shiftPeriod(view, date, 1))}>
          Next<span className="sr-only"> {noun}</span>
        </AppLink>
      </nav>
      <h2 className="cal-period" id="cal-period">
        {periodLabel(view, date)}
      </h2>
      <CalendarViewSwitch view={view} date={date} />
    </div>
  );
}
