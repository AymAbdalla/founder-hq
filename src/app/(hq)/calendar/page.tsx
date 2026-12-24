import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { CalendarBoard } from "@/components/calendar-board";
import type { CalendarCard } from "@/components/calendar-block";
import { PeriodBar } from "@/components/calendar-parts";
import { requireSignedIn } from "@/components/signed-in";
import { ViewSwitch } from "@/components/view-switch";
import { parseDate, periodDays } from "@/lib/calendar";
import { currentView } from "@/lib/calendar-view";
import { listItems } from "@/lib/items/data";
import { itemRef } from "@/lib/items/input";
import { currentSort } from "@/lib/items/sort";
import { orderItems } from "@/lib/items/views";
import { currentToday } from "@/lib/time-zone";

export const metadata = { title: "Calendar · Founder HQ" };

// Items on their due date, as 3 days or a week, stacked under each day (not placed by time).
// The address decides what shows (`?view=3day|week&date=YYYY-MM-DD`), so every state of the page
// is a link. With no view in the address the view saved on this device is used, then the screen
// size: 3 days on a phone, a week on a computer. A bad view or date falls back (month included).
export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const params = await searchParams;
  const today = await currentToday();
  const view = await currentView(params.view);
  const date = parseDate(params.date, today);
  const days = periodDays(view, date);
  const [items, sort] = await Promise.all([listItems(), currentSort()]);

  // What the calendar can show: every dated item unless its project is archived, in list order.
  // Open items due before today are shown in the Overdue group whatever period is on screen.
  const dated = (items.ok ? items.value : []).filter((item) => item.due_date !== null && item.project?.status !== "archived");
  const cards: CalendarCard[] = orderItems(dated, sort)
    .filter((item) => item.due_date !== null && (days.includes(item.due_date) || (item.done_at === null && item.due_date < today)))
    .map((item) => ({
      id: item.id,
      title: item.title,
      date: item.due_date as string,
      time: item.due_time ? item.due_time.slice(0, 5) : null,
      done: item.done_at !== null,
      state: item.state,
      ref: itemRef(item.ref_number),
      waitsOn: item.waitsOn,
      holdsUp: item.holdsUp,
      priority: item.priority,
      project: item.project?.name ?? null,
      color: item.project?.color ?? null,
      reminder: item.kind === "reminder",
    }));
  const anyInPeriod = cards.some((card) => days.includes(card.date) && (card.done || card.date >= today));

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
      {items.ok && !anyInPeriod && <p className="cal-empty">Nothing due {view === "week" ? "in this week" : "in these 3 days"}. Tasks show here on their due date.</p>}
      {items.ok && <CalendarBoard cards={cards} days={days} today={today} />}
    </AppFrame>
  );
}
