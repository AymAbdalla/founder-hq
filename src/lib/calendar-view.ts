import "server-only";
import { cookies } from "next/headers";
import { NARROW_COOKIE, VIEW_COOKIE, chooseView, type CalendarView } from "./calendar";

// Which view the calendar opens on: the address if it names one, else the view remembered on
// this device (hq-cal-view), else the screen size the browser reported (hq-narrow): 3 days on a
// phone, a week on a computer. Only the exact cookie values are accepted.
export async function currentView(param: string | string[] | undefined): Promise<CalendarView> {
  const jar = await cookies();
  return chooseView({ param, saved: jar.get(VIEW_COOKIE)?.value, narrow: jar.get(NARROW_COOKIE)?.value });
}
