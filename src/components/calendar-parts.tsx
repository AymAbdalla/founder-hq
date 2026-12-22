import { AppLink } from "@/components/app-link";
import { calendarHref, dayNumber, fullDateLabel, monthOf, periodLabel, shiftPeriod, shortDayLabel, weekdayName, type CalendarView } from "@/lib/calendar";
import type { Item } from "@/lib/items/data";
import { KIND_LABEL } from "@/lib/items/input";

// Pieces of the calendar page. All plain server markup: the address decides what is shown, so
// nothing here needs JavaScript. The phone and computer layouts are the same markup; the
// stylesheet (styles/calendar.css) shows or hides the parts that differ.

export type CalendarContext = { view: CalendarView; date: string; today: string };

const WEEKDAY_HEADS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_VISIBLE = 3; // titles per day in the computer month grid
const DOTS_MAX = 3;

export function PeriodBar({ view, date }: { view: CalendarView; date: string }) {
  const noun = view === "month" ? "month" : "week";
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
      <nav className="cal-modes" aria-label="Month or week">
        <AppLink href={calendarHref("month", date)} aria-current={view === "month" ? "page" : undefined}>
          Month
        </AppLink>
        <AppLink href={calendarHref("week", date)} aria-current={view === "week" ? "page" : undefined}>
          Week
        </AppLink>
      </nav>
    </div>
  );
}

type CalItem = Item;

// One item on the calendar: its time, its title as a link, and marks in words.
function CalendarItem({ item, today }: { item: CalItem; today: string }) {
  const done = item.done_at !== null;
  const late = !done && item.due_date !== null && item.due_date < today;
  return (
    <li className="cal-item" data-done={done || undefined} data-late={late || undefined}>
      {item.due_time && <span className="cal-time">{item.due_time}</span>}
      <AppLink className="cal-title" href={`/items/${item.id}`}>
        {item.title}
      </AppLink>
      {late && (
        <span className="cal-mark" data-mark="late">
          Overdue
        </span>
      )}
      {done && (
        <span className="cal-mark" data-mark="done">
          Done
        </span>
      )}
      {item.kind === "reminder" && (
        <span className="cal-mark" data-mark="kind">
          {KIND_LABEL.reminder}
        </span>
      )}
    </li>
  );
}

function ItemList({ items, today }: { items: CalItem[]; today: string }) {
  return (
    <ul className="cal-items">
      {items.map((item) => (
        <CalendarItem key={item.id} item={item} today={today} />
      ))}
    </ul>
  );
}

const countWords = (n: number) => (n === 0 ? "no items" : n === 1 ? "1 item" : `${n} items`);

// The month as a real table: weekday column headings and a cell for each day, named with its
// whole date. Seven columns on a computer with up to three titles per day. On a phone the
// titles give way to a dot count, and each day is a link that selects it.
export function MonthTable({ ctx, byDay, weeks }: { ctx: CalendarContext; byDay: Map<string, CalItem[]>; weeks: string[][] }) {
  const { date, today } = ctx;
  const shownMonth = monthOf(date);
  return (
    <table className="cal-grid">
      <caption className="sr-only">{periodLabel("month", date)}</caption>
      <thead>
        <tr>
          {WEEKDAY_HEADS.map((head, i) => (
            <th key={head} scope="col" abbr={weekdayName(weeks[0][i])}>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0]}>
            {week.map((day) => {
              const items = byDay.get(day) ?? [];
              const isToday = day === today;
              const label = fullDateLabel(day);
              return (
                <td
                  key={day}
                  className="cal-cell"
                  data-date={day}
                  data-today={isToday || undefined}
                  data-outside={monthOf(day) !== shownMonth || undefined}
                  data-busy={items.length > 0 || undefined}
                  aria-current={isToday ? "date" : undefined}
                >
                  <span className="cal-fulldate sr-only">{label}</span>
                  <div className="cal-wide">
                    <div className="cal-daytop">
                      <AppLink className="cal-num" href={calendarHref("week", day)} aria-label={`Show the week of ${label}`}>
                        {dayNumber(day)}
                      </AppLink>
                      {isToday && <span className="cal-today-tag">Today</span>}
                    </div>
                    {items.length > 0 && (
                      <>
                        <ItemList items={items.slice(0, MONTH_VISIBLE)} today={today} />
                        {items.length > MONTH_VISIBLE && (
                          <AppLink className="cal-more" href={calendarHref("week", day)} aria-label={`+${items.length - MONTH_VISIBLE} more on ${label}`}>
                            +{items.length - MONTH_VISIBLE} more
                          </AppLink>
                        )}
                      </>
                    )}
                  </div>
                  <AppLink
                    className="cal-pick"
                    href={calendarHref("month", day)}
                    aria-label={`${label}, ${countWords(items.length)}${isToday ? ", today" : ""}`}
                    aria-current={day === date ? "true" : undefined}
                    data-selected={day === date || undefined}
                  >
                    <span className="cal-pick-num" aria-hidden="true">
                      {dayNumber(day)}
                    </span>
                    <span className="cal-dots" aria-hidden="true">
                      {Array.from({ length: Math.min(items.length, DOTS_MAX) }, (_, i) => (
                        <span key={i} className="cal-dot" />
                      ))}
                    </span>
                  </AppLink>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// One day as a labelled section with its full list. Used for each day of the week, and, on a
// phone, under the month grid for the chosen day.
export function DaySection({ day, items, today, level = "week" }: { day: string; items: CalItem[]; today: string; level?: "week" | "selected" }) {
  const isToday = day === today;
  const id = `cal-day-${level}-${day}`;
  return (
    <section className="cal-day" data-date={day} data-today={isToday || undefined} aria-labelledby={id} aria-current={level === "week" && isToday ? "date" : undefined}>
      <h3 id={id}>
        {level === "week" ? (
          <>
            <span aria-hidden="true">{shortDayLabel(day)}</span>
            <span className="sr-only">{fullDateLabel(day)}</span>
          </>
        ) : (
          fullDateLabel(day)
        )}
        {isToday && <span className="cal-today-tag">Today</span>}
      </h3>
      {items.length > 0 ? (
        <ItemList items={items} today={today} />
      ) : (
        <p className="cal-none">Nothing due</p>
      )}
    </section>
  );
}
