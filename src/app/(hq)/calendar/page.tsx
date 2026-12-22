import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { DaySection, MonthTable, PeriodBar } from "@/components/calendar-parts";
import { requireSignedIn } from "@/components/signed-in";
import { ViewSwitch } from "@/components/view-switch";
import { dayItems, monthWeeks, parseDate, parseView, periodRange, weekDays } from "@/lib/calendar";
import { listItems } from "@/lib/items/data";
import { currentSort } from "@/lib/items/sort";
import { orderItems } from "@/lib/items/views";
import { currentToday } from "@/lib/time-zone";

export const metadata = { title: "Calendar · Founder HQ" };

// Plan slice 28: items on their due date, as a month or a week. The address decides what shows
// (`?view=month|week&date=YYYY-MM-DD`), so every state of the page is a link and nothing here
// needs JavaScript. A bad view or date falls back to the month of today.
export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const params = await searchParams;
  const today = await currentToday();
  const view = parseView(params.view);
  const date = parseDate(params.date, today);
  const range = periodRange(view, date);
  const [items, sort] = await Promise.all([listItems(), currentSort()]);

  // Every dated item in the shown range, open or done, unless its project is archived.
  const inRange = (items.ok ? items.value : []).filter(
    (item) => item.due_date !== null && item.due_date >= range.from && item.due_date <= range.to && item.project?.status !== "archived",
  );
  const byDay = dayItems(orderItems(inRange, sort));
  const monthPrefix = date.slice(0, 7);
  const anyInPeriod = view === "week" ? inRange.length > 0 : inRange.some((item) => item.due_date?.startsWith(monthPrefix));

  return (
    <AppFrame current="/calendar">
      <div className="page-head">
        <h1>Calendar</h1>
        <ViewSwitch current="calendar" />
      </div>
      <PeriodBar view={view} date={date} />
      {!items.ok && (
        <p role="alert" className="alert">
          Couldn&apos;t load your items. Try again in a moment.
        </p>
      )}
      {items.ok && !anyInPeriod && (
        <p className="cal-empty">Nothing due this {view}. Items show here on their due date.</p>
      )}
      {view === "month" ? (
        <>
          <MonthTable ctx={{ view, date, today }} byDay={byDay} weeks={monthWeeks(date)} />
          <div className="cal-selected">
            <DaySection day={date} items={byDay.get(date) ?? []} today={today} level="selected" />
          </div>
        </>
      ) : (
        <div className="cal-week">
          {weekDays(date).map((day) => (
            <DaySection key={day} day={day} items={byDay.get(day) ?? []} today={today} />
          ))}
        </div>
      )}
    </AppFrame>
  );
}
