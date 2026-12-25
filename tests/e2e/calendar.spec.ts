import { expect, test, type Locator, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slice 34: the calendar at /calendar. Three days or a week, each day a column of stacked
// blocks (not placed by time), an Overdue group, and a task moves to another day by drag, by its
// Move panel and by the keyboard. The address decides what shows. A real touch screen and
// VoiceOver are manual runs; here the phone is a 390px-wide browser.

// A zone far from UTC, so "today" must come from the browser's time zone, not the server's.
test.use({ timezoneId: "Pacific/Auckland" });

// 12 March 2031 is a Wednesday; its week runs Mon 10 to Sun 16.
const WED = "2031-03-12";
const THREE = `/calendar?view=3day&date=${WED}`;
const WEEK = `/calendar?view=week&date=${WED}`;

type Seed = { title: string; date?: string; time?: string; kind?: string; done?: boolean; project?: string; priority?: string };

const owner = (email: string) => `(select id from auth.users where email = ${sqlText(email)})`;

function seedProjects(email: string, projects: { name: string; color?: string; archived?: boolean }[]) {
  for (const p of projects) {
    localSql(`insert into public.projects (account_id, name, status, color) values (${owner(email)}, ${sqlText(p.name)}, ${p.archived ? "'archived'" : "'active'"}, ${p.color ? sqlText(p.color) : "null"})`);
  }
}

function seed(email: string, rows: Seed[]) {
  for (const r of rows) {
    const project = r.project ? `(select id from public.projects where account_id = ${owner(email)} and name = ${sqlText(r.project)})` : "null";
    localSql(`insert into public.items (account_id, project_id, title, due_date, due_time, kind, priority, done_at)
      values (${owner(email)}, ${project}, ${sqlText(r.title)}, ${r.date ? sqlText(r.date) : "null"}, ${r.time ? sqlText(r.time) : "null"}, ${sqlText(r.kind ?? "todo")}, ${r.priority ? sqlText(r.priority) : "null"}, ${r.done ? "now()" : "null"})`);
  }
}

const dueOf = (email: string, title: string) =>
  sqlRows(`select due_date::text as due_date, due_time::text as due_time from public.items where account_id = ${owner(email)} and title = ${sqlText(title)}`)[0];

const main = (page: Page) => page.getByRole("main");
const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 2, name });
const day = (page: Page, date: string) => page.locator(`section.cal-day[data-date="${date}"]`);
const days = (page: Page) => page.locator("section.cal-day");
const blockIn = (page: Page, title: string) => page.locator(".cal-block").filter({ hasText: title });
const moveSummary = (page: Page, title: string) => page.locator(`summary[aria-label="Move ${title}"]`);
const status = (page: Page) => page.getByRole("main").getByRole("status");
const settle = (page: Page) => page.waitForLoadState("networkidle");

// What the browser says today is, in the test's zone (Auckland).
const browserDate = (page: Page) => page.evaluate(() => new Date().toLocaleDateString("en-CA"));
const shift = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const label = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// Visit a page once so the zone cookie is set and the server's "today" matches the browser's.
async function settledToday(page: Page) {
  await page.goto("/");
  await settle(page);
  return browserDate(page);
}

async function noSideways(page: Page, width: number, where: string) {
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll, where).toBeLessThanOrEqual(width);
}

const SAMPLE: Seed[] = [
  { title: "Send the invoices", date: WED, time: "09:30", project: "Pocket Pantry", priority: "high" },
  { title: "Plan the offsite", date: WED, project: "Crumb & Co.", priority: "low" },
  { title: "Call the printer", date: WED, time: "14:00", kind: "reminder" },
  { title: "Finished brochure", date: "2031-03-13", done: true, project: "Pocket Pantry", priority: "medium" },
  { title: "Someday idea", kind: "idea" },
  { title: "Next week task", date: "2031-03-17", project: "Crumb & Co." },
];

async function withSample(page: Page, label: string) {
  const email = await signInNewAccount(page, label);
  seedProjects(email, [
    { name: "Pocket Pantry", color: "blue" },
    { name: "Crumb & Co.", color: "orange" },
  ]);
  seed(email, SAMPLE);
  return email;
}

test("there is no month view: the address, the buttons and the page have none", async ({ page }) => {
  await withSample(page, "cal-nomonth");
  await page.goto(WEEK);
  await expect(page.locator("table")).toHaveCount(0);
  await expect(main(page).getByRole("link", { name: /^month$/i })).toHaveCount(0);
  const toggle = page.getByRole("navigation", { name: "3 days or week" });
  await expect(toggle.getByRole("link")).toHaveText(["3 days", "Week"]);
  // The old address falls back to a view that exists, and keeps the date.
  await page.goto(`/calendar?view=month&date=${WED}`);
  await expect(page.locator("section.cal-day")).not.toHaveCount(0);
  await expect(page.locator(`section.cal-day[data-date="${WED}"]`)).toBeVisible();
  await expect(main(page)).not.toContainText(/month/i);
});

test("3 days shows the date and the two after it; Previous and Next move by 3 days", async ({ page }) => {
  await withSample(page, "cal-3day");
  await page.goto(THREE);
  await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
  await expect(heading(page, "Mar 12 – 14, 2031")).toBeVisible();
  await expect(days(page)).toHaveCount(3);
  await expect(days(page).nth(0)).toHaveAttribute("data-date", "2031-03-12");
  await expect(days(page).nth(2)).toHaveAttribute("data-date", "2031-03-14");
  await expect(page.getByRole("navigation", { name: "3 days or week" }).getByRole("link", { name: "3 days" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "View", exact: true }).getByRole("link", { name: "Calendar" })).toHaveAttribute("aria-current", "page");
  // Each day is a labelled section with its whole date for a screen reader.
  await expect(page.getByRole("region", { name: "Wednesday, March 12, 2031" })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Period" });
  await nav.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/view=3day&date=2031-03-15/);
  await expect(heading(page, "Mar 15 – 17, 2031")).toBeVisible();
  await nav.getByRole("link", { name: "Previous" }).click();
  await nav.getByRole("link", { name: "Previous" }).click();
  await expect(heading(page, "Mar 9 – 11, 2031")).toBeVisible();
  await nav.getByRole("link", { name: "Today" }).click();
  const today = await browserDate(page);
  await expect(days(page).first()).toHaveAttribute("data-date", today);
  await expect(days(page)).toHaveCount(3);
});

test("the week is Monday to Sunday around the date; Previous and Next move by 7 days", async ({ page }) => {
  await withSample(page, "cal-week");
  await page.goto(WEEK);
  await expect(heading(page, "Mar 10 – 16, 2031")).toBeVisible();
  await expect(days(page)).toHaveCount(7);
  await expect(days(page).first()).toHaveAttribute("data-date", "2031-03-10");
  await expect(days(page).last()).toHaveAttribute("data-date", "2031-03-16");
  const nav = page.getByRole("navigation", { name: "Period" });
  await nav.getByRole("link", { name: "Next" }).click();
  await expect(heading(page, "Mar 17 – 23, 2031")).toBeVisible();
  await expect(day(page, "2031-03-17")).toContainText("Next week task");
  await nav.getByRole("link", { name: "Previous" }).click();
  await nav.getByRole("link", { name: "Previous" }).click();
  await expect(heading(page, "Mar 3 – 9, 2031")).toBeVisible();
  // A Sunday belongs to the week that ends on it.
  await page.goto("/calendar?view=week&date=2031-03-16");
  await expect(days(page).first()).toHaveAttribute("data-date", "2031-03-10");
  // Switching keeps the date.
  await page.getByRole("navigation", { name: "3 days or week" }).getByRole("link", { name: "3 days" }).click();
  await expect(days(page).first()).toHaveAttribute("data-date", "2031-03-16");
  // Today goes back to the browser's own today, in the browser's own zone.
  await page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "Today" }).click();
  await expect(days(page).first()).toHaveAttribute("data-date", await browserDate(page));
});

test("a bad view or date in the address falls back to a real view and today", async ({ page }) => {
  await signInNewAccount(page, "cal-fallback");
  const today = await settledToday(page);
  for (const bad of ["?view=year&date=2031-02-30", "?view=&date=soon", "?date=2031-13-01&view=%3Cscript%3E", "?view=month", "?view=month&date=garbage"]) {
    await page.goto(`/calendar${bad}`);
    await expect(days(page).first(), bad).toBeVisible();
    // The week of today (a computer-size window with nothing remembered), with today inside it.
    await expect(page.locator('section.cal-day[aria-current="date"]'), bad).toHaveAttribute("data-date", today);
  }
  // A good date with a bad view keeps the date; a good view with a bad date keeps the view.
  await page.goto("/calendar?view=nope&date=2031-03-15");
  await expect(days(page).filter({ has: page.locator(`[id="cal-day-2031-03-15"]`) })).toHaveCount(1);
  await page.goto("/calendar?view=3day&date=2031-02-30");
  await expect(days(page)).toHaveCount(3);
  await expect(days(page).first()).toHaveAttribute("data-date", today);
  // Dates far outside the supported years are held inside them.
  await page.goto("/calendar?view=3day&date=9999-12-31");
  await expect(days(page).first()).toHaveAttribute("data-date", "2100-12-31");
});

test("a phone opens on 3 days and a computer on a week, with nothing remembered", async ({ browser }) => {
  for (const [size, expected] of [[{ width: 390, height: 844 }, 3], [{ width: 1440, height: 900 }, 7]] as const) {
    const context = await browser.newContext({ viewport: size, timezoneId: "Pacific/Auckland" });
    const page = await context.newPage();
    await signInNewAccount(page, `cal-default-${size.width}`);
    // A fresh device: the screen-size cookie is the only thing set, by the page itself.
    await page.goto("/calendar");
    await expect(days(page)).toHaveCount(expected);
    const cookies = await context.cookies();
    expect(cookies.find((c) => c.name === "hq-narrow")?.value).toBe(expected === 3 ? "1" : "0");
    expect(cookies.find((c) => c.name === "hq-cal-view")).toBeUndefined();
    await context.close();
  }
});

test("the chosen view is remembered after a reload and on a later visit", async ({ page }) => {
  await withSample(page, "cal-remember");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/calendar");
  await expect(days(page)).toHaveCount(7);
  const toggle = page.getByRole("navigation", { name: "3 days or week" });
  await toggle.getByRole("link", { name: "3 days" }).click();
  await expect(days(page)).toHaveCount(3);
  expect((await page.context().cookies()).find((c) => c.name === "hq-cal-view")?.value).toBe("3day");
  // No view in the address: the remembered one wins over the screen size.
  await page.goto("/calendar");
  await expect(days(page)).toHaveCount(3);
  await page.reload();
  await expect(days(page)).toHaveCount(3);
  await page.goto("/board");
  await page.goto("/calendar?date=2031-03-12");
  await expect(days(page)).toHaveCount(3);
  // An explicit view in the address wins over the cookie.
  await page.goto("/calendar?view=week");
  await expect(days(page)).toHaveCount(7);
  await toggle.getByRole("link", { name: "Week" }).click();
  await page.goto("/calendar");
  await expect(days(page)).toHaveCount(7);
  // Only the exact cookie values count: junk is ignored and the screen decides again.
  await page.context().addCookies([{ name: "hq-cal-view", value: "month", url: "http://localhost:3102" }]);
  await page.goto("/calendar");
  await expect(days(page)).toHaveCount(7);
  await page.setViewportSize({ width: 390, height: 844 });
  // The page notes the new width in its cookie; the next visit then opens on 3 days.
  await expect.poll(async () => (await page.context().cookies()).find((c) => c.name === "hq-narrow")?.value).toBe("1");
  await page.goto("/calendar");
  await expect(days(page)).toHaveCount(3);
});

test("a block shows its project, priority in words, time, Done and Reminder; empty days say so", async ({ page }) => {
  await withSample(page, "cal-blocks");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(WEEK);
  const wed = day(page, WED);
  await expect(wed.locator(".cal-block")).toHaveCount(3);
  // Timed blocks first, by time; then the rest in list order.
  await expect(wed.locator(".cal-title")).toHaveText(["Send the invoices", "Call the printer", "Plan the offsite"]);
  const invoices = blockIn(page, "Send the invoices");
  await expect(invoices).toContainText("Pocket Pantry");
  await expect(invoices).toContainText("High");
  await expect(invoices).toContainText("09:30");
  await expect(invoices).toHaveAttribute("data-pc", "blue");
  await expect(invoices.locator(".cal-shape")).toHaveAttribute("aria-hidden", "true");
  await expect(blockIn(page, "Plan the offsite")).toContainText("Low");
  await expect(blockIn(page, "Plan the offsite")).toHaveAttribute("data-pc", "orange");
  // No project: said in words, no colour bar colour; no priority: no mark at all.
  const printer = blockIn(page, "Call the printer");
  await expect(printer).toContainText("No project");
  await expect(printer).toContainText("Reminder");
  await expect(printer).toContainText("14:00");
  await expect(printer.locator(".cal-prio")).toHaveCount(0);
  await expect(printer).not.toHaveAttribute("data-pc", /.+/);
  // The project's colour is on the bar, and two projects differ.
  const bar = (title: string) => blockIn(page, title).locator(".cal-stripe").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await bar("Send the invoices")).not.toBe(await bar("Plan the offsite"));
  // The three priorities are three different shapes.
  const shapes = new Set<string>();
  for (const title of ["Send the invoices", "Plan the offsite", "Finished brochure"]) {
    shapes.add(await blockIn(page, title).locator(".cal-shape").evaluate((el) => getComputedStyle(el).clipPath + getComputedStyle(el).borderTopStyle));
  }
  expect(shapes.size).toBe(3);
  // Done is a word; a done item is never called Overdue.
  const done = blockIn(page, "Finished brochure");
  await expect(done).toContainText("Done");
  await expect(done).toContainText("Medium");
  await expect(main(page)).not.toContainText("Overdue");
  await expect(invoices).not.toContainText("Done");
  await expect(day(page, "2031-03-11")).toContainText("Nothing due");
  await expect(main(page)).not.toContainText("Someday idea");
  await expect(main(page)).not.toContainText("Next week task");
});

test("tapping a block's title opens the side panel, and its Open task link opens the task", async ({ page }) => {
  await withSample(page, "cal-open");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(THREE);
  const link = page.getByRole("link", { name: "Plan the offsite", exact: true });
  await expect(link).toHaveAttribute("href", /^\/items\/[0-9a-f-]{36}$/);
  // Since slice 46 the title opens the side panel; the link itself still points at the task.
  await link.click();
  const panel = page.getByRole("complementary", { name: "Task details: Plan the offsite" });
  await expect(panel).toBeVisible();
  await noSideways(page, 390, "phone calendar with the panel open");
  await panel.getByRole("link", { name: "Open task" }).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Plan the offsite" })).toBeVisible();
});

test("an empty period says so in words", async ({ page }) => {
  await signInNewAccount(page, "cal-empty");
  await page.goto(THREE);
  await expect(main(page)).toContainText("Nothing due in these 3 days.");
  await expect(day(page, WED)).toContainText("Nothing due");
  await page.goto(WEEK);
  await expect(main(page)).toContainText("Nothing due in this week.");
});

test("items of an archived project stay off the calendar", async ({ page }) => {
  const email = await signInNewAccount(page, "cal-archived");
  seedProjects(email, [{ name: "Shelved", color: "slate", archived: true }]);
  seed(email, [{ title: "Hidden away", date: WED, project: "Shelved" }, { title: "Hidden and late", date: "2020-01-01", project: "Shelved" }, { title: "Visible one", date: WED }]);
  await page.goto(WEEK);
  await expect(day(page, WED)).toContainText("Visible one");
  await expect(main(page)).not.toContainText("Hidden");
});

test("the day that is today is marked, decided by the browser's time zone", async ({ page }) => {
  await signInNewAccount(page, "cal-today");
  const today = await settledToday(page);
  for (const view of ["week", "3day"]) {
    await page.goto(`/calendar?view=${view}`);
    const marked = page.locator('[aria-current="date"]');
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveAttribute("data-date", today);
    await expect(marked).toContainText("Today");
  }
});

test("Overdue: each open late task sits once in the group, not under its old day; done late tasks stay under their day", async ({ page }) => {
  const email = await signInNewAccount(page, "cal-overdue");
  const today = await settledToday(page);
  seedProjects(email, [{ name: "Pocket Pantry", color: "teal" }]);
  const yesterday = shift(today, -1);
  const old = shift(today, -20);
  seed(email, [
    { title: "Late and open", date: yesterday, project: "Pocket Pantry" },
    { title: "Late and done", date: yesterday, done: true },
    { title: "Long overdue", date: old },
    { title: "Due today", date: today },
  ]);
  await page.goto(`/calendar?view=3day&date=${shift(today, -2)}`);
  const group = page.getByRole("region", { name: "Overdue", exact: true });
  await expect(group).toBeVisible();
  await expect(group.locator("> details > summary")).toContainText("Overdue");
  await expect(group.locator("> details > summary .cal-count")).toContainText("2");
  await expect(group.locator(".cal-block")).toHaveCount(2);
  await expect(group.locator(".cal-title")).toHaveText(["Long overdue", "Late and open"]);
  await expect(group).toContainText(`Due ${label(old)}`);
  await expect(group).toContainText(`Due ${label(yesterday)}`);
  await expect(group).not.toContainText("Late and done");
  // Once: nowhere else on the page.
  await expect(page.locator(".cal-block").filter({ hasText: "Late and open" })).toHaveCount(1);
  await expect(day(page, yesterday)).not.toContainText("Late and open");
  // A done late task stays under the day it was due, with no Overdue word.
  const done = day(page, yesterday).locator(".cal-block").filter({ hasText: "Late and done" });
  await expect(done).toContainText("Done");
  await expect(done).not.toContainText("Overdue");
  await expect(done).not.toContainText("Due ");
  await expect(day(page, today)).toContainText("Due today");
  // Whatever period is shown, the group is there, and in either view.
  for (const path of [`/calendar?view=week&date=2031-03-12`, `/calendar?view=3day&date=2031-03-12`]) {
    await page.goto(path);
    await expect(page.getByRole("region", { name: "Overdue", exact: true }).locator(".cal-block")).toHaveCount(2);
  }
});

test("Overdue is open with 5 or fewer and closed, with its count, with more", async ({ page }) => {
  const email = await signInNewAccount(page, "cal-overdue-many");
  const today = await settledToday(page);
  seed(email, Array.from({ length: 5 }, (_, i) => ({ title: `Late ${i + 1}`, date: shift(today, -(i + 1)) })));
  await page.goto(THREE);
  const group = page.getByRole("region", { name: "Overdue", exact: true });
  await expect(group.locator("> details")).toHaveAttribute("open", "");
  await expect(group.locator(".cal-block").first()).toBeVisible();
  seed(email, [{ title: "Late 6", date: shift(today, -6) }]);
  await page.goto(THREE);
  await expect(group.locator("> details")).not.toHaveAttribute("open", /.*/);
  await expect(group.locator("> details > summary")).toContainText("Overdue");
  await expect(group.locator("> details > summary .cal-count")).toContainText("6");
  await expect(group.locator(".cal-block").first()).toBeHidden();
  await group.locator("> details > summary").click();
  await expect(group.locator(".cal-block")).toHaveCount(6);
});

test("drag: a block dropped on another day moves it, announced, saved, with its time kept", async ({ page }) => {
  const email = await withSample(page, "cal-drag");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(WEEK);
  await settle(page);
  const source = blockIn(page, "Send the invoices");
  const target = day(page, "2031-03-14");
  await source.hover();
  await page.mouse.down();
  await target.hover();
  await target.hover({ position: { x: 40, y: 120 } });
  await expect(target).toHaveAttribute("data-over", "true");
  await page.mouse.up();
  await expect(target.locator(".cal-block").filter({ hasText: "Send the invoices" })).toBeVisible();
  await expect(day(page, WED).locator(".cal-block").filter({ hasText: "Send the invoices" })).toHaveCount(0);
  await expect(status(page)).toHaveText("Moved Send the invoices to Friday, March 14");
  await expect.poll(() => dueOf(email, "Send the invoices")).toEqual({ due_date: "2031-03-14", due_time: "09:30:00" });
  await page.reload();
  await expect(day(page, "2031-03-14").locator(".cal-block").filter({ hasText: "Send the invoices" })).toBeVisible();
  await expect(blockIn(page, "Send the invoices")).toContainText("09:30");
});

test("drag: an overdue block dropped on a day leaves the Overdue group", async ({ page }) => {
  const email = await signInNewAccount(page, "cal-drag-late");
  const today = await settledToday(page);
  seed(email, [{ title: "Slipped task", date: shift(today, -3) }]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/calendar?view=week");
  await settle(page);
  const group = page.getByRole("region", { name: "Overdue", exact: true });
  const source = group.locator(".cal-block").filter({ hasText: "Slipped task" });
  const target = day(page, today);
  await source.hover();
  await page.mouse.down();
  await target.hover();
  await target.hover({ position: { x: 40, y: 120 } });
  await page.mouse.up();
  await expect(target.locator(".cal-block").filter({ hasText: "Slipped task" })).toBeVisible();
  await expect(group).toHaveCount(0);
  await expect.poll(() => dueOf(email, "Slipped task")?.due_date).toBe(today);
});

test("phone: the Move panel has Day before, Day after, a button per day and a date field, with touch-sized targets", async ({ page }) => {
  const email = await withSample(page, "cal-panel");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(THREE);
  await settle(page);
  const summary = moveSummary(page, "Send the invoices");
  const box = await summary.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(40);
  expect(box!.width).toBeGreaterThanOrEqual(40);
  await summary.click();
  const panel = page.getByRole("group", { name: "Move Send the invoices to" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("button")).toHaveText(["Day before", "Day after", "Thu, Mar 13", "Fri, Mar 14", "Move"]);
  await expect(panel.getByLabel("Another day")).toBeVisible();
  for (const button of await panel.getByRole("button").all()) {
    const b = await button.boundingBox();
    expect(b!.height, (await button.textContent()) ?? "").toBeGreaterThanOrEqual(40);
    expect(b!.width).toBeGreaterThanOrEqual(40);
  }
  const field = await panel.getByLabel("Another day").boundingBox();
  expect(field!.height).toBeGreaterThanOrEqual(40);
  await noSideways(page, 390, "open panel at 390");

  await panel.getByRole("button", { name: "Day after" }).click();
  await expect(status(page)).toHaveText("Moved Send the invoices to Thursday, March 13");
  await expect(day(page, "2031-03-13").locator(".cal-block").filter({ hasText: "Send the invoices" })).toBeVisible();
  await expect.poll(() => dueOf(email, "Send the invoices")).toEqual({ due_date: "2031-03-13", due_time: "09:30:00" });

  // A day button, then the date field for a day that is not on screen.
  await moveSummary(page, "Send the invoices").click();
  await page.getByRole("group", { name: "Move Send the invoices to" }).getByRole("button", { name: "Fri, Mar 14" }).click();
  await expect(status(page)).toHaveText("Moved Send the invoices to Friday, March 14");
  await moveSummary(page, "Send the invoices").click();
  const again = page.getByRole("group", { name: "Move Send the invoices to" });
  await again.getByLabel("Another day").fill("2031-04-02");
  await again.getByRole("button", { name: "Move", exact: true }).click();
  await expect(status(page)).toHaveText("Moved Send the invoices to Wednesday, April 2. It is outside the days shown.");
  await expect(blockIn(page, "Send the invoices")).toHaveCount(0);
  await expect.poll(() => dueOf(email, "Send the invoices")).toEqual({ due_date: "2031-04-02", due_time: "09:30:00" });
  await page.reload();
  await expect(main(page)).not.toContainText("Send the invoices");
  await page.goto("/calendar?view=3day&date=2031-04-02");
  await expect(day(page, "2031-04-02").locator(".cal-block").filter({ hasText: "Send the invoices" })).toContainText("09:30");
});

test("the Move panel works before the page's own code has loaded", async ({ page }) => {
  const email = await withSample(page, "cal-prehydrate");
  // Keep the page's scripts from loading, so the panel stays plain forms the server sent.
  await page.route("**/_next/static/chunks/**", (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(THREE);
  await moveSummary(page, "Send the invoices").click();
  await page.getByRole("group", { name: "Move Send the invoices to" }).getByRole("button", { name: "Day after" }).click();
  await expect(day(page, "2031-03-13").locator(".cal-block").filter({ hasText: "Send the invoices" })).toBeVisible();
  await expect.poll(() => dueOf(email, "Send the invoices")).toEqual({ due_date: "2031-03-13", due_time: "09:30:00" });
  // The date field is a plain form too.
  await moveSummary(page, "Send the invoices").click();
  const panel = page.getByRole("group", { name: "Move Send the invoices to" });
  await panel.getByLabel("Another day").fill("2031-03-14");
  await panel.getByRole("button", { name: "Move", exact: true }).click();
  await expect(day(page, "2031-03-14").locator(".cal-block").filter({ hasText: "Send the invoices" })).toBeVisible();
  await expect.poll(() => dueOf(email, "Send the invoices")).toEqual({ due_date: "2031-03-14", due_time: "09:30:00" });
});

test("keyboard: arrow keys move a task a day, focus stays on it, and the panel works with Tab, Enter and Escape", async ({ page }) => {
  const email = await withSample(page, "cal-keys");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(WEEK);
  await settle(page);
  await expect(page.locator(".cal-help")).toContainText("arrow key");

  const inDay = (date: string) => day(page, date).locator(".cal-block").filter({ hasText: "Plan the offsite" });
  await page.getByRole("link", { name: "Plan the offsite", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(inDay("2031-03-13")).toBeFocused();
  await expect(status(page)).toHaveText("Moved Plan the offsite to Thursday, March 13");
  await page.keyboard.press("ArrowRight");
  await expect(inDay("2031-03-14")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(inDay("2031-03-13")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(inDay(WED)).toBeFocused();
  await expect(status(page)).toHaveText("Moved Plan the offsite to Wednesday, March 12");
  await expect.poll(() => dueOf(email, "Plan the offsite")?.due_date).toBe(WED);
  await page.keyboard.press("ArrowRight");
  await expect(inDay("2031-03-13")).toBeFocused();
  await expect.poll(() => dueOf(email, "Plan the offsite")?.due_date).toBe("2031-03-13");
  await page.reload();
  await expect(inDay("2031-03-13")).toBeVisible();

  // The Move panel: Enter opens it, Tab walks its buttons, Escape closes it and returns to Move.
  const summary = moveSummary(page, "Plan the offsite");
  await summary.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("group", { name: "Move Plan the offsite to" });
  await expect(panel).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "Day before" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(summary).toBeFocused();
  // Enter on a panel button moves the task; arrows inside the date field do not.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "Day after" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(day(page, "2031-03-14").locator(".cal-block").filter({ hasText: "Plan the offsite" })).toBeFocused();
  await moveSummary(page, "Plan the offsite").focus();
  await page.keyboard.press("Enter");
  await panel.getByLabel("Another day").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => dueOf(email, "Plan the offsite")?.due_date).toBe("2031-03-14");
});

test("a move that can't be saved goes back, with an alert in words", async ({ page, context }) => {
  await withSample(page, "cal-offline");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(THREE);
  await settle(page);
  await moveSummary(page, "Send the invoices").click();
  await context.setOffline(true);
  await page.getByRole("group", { name: "Move Send the invoices to" }).getByRole("button", { name: "Day after" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Not saved" });
  await expect(alert).toContainText("Send the invoices");
  await expect(alert).toContainText("Wednesday, March 12, 2031");
  await expect(day(page, WED).locator(".cal-block").filter({ hasText: "Send the invoices" })).toBeVisible();
  await context.setOffline(false);
});

test("a second account never sees or moves the first one's tasks", async ({ page, browser }) => {
  const email = await withSample(page, "cal-iso-a");
  await page.goto(THREE);
  await expect(blockIn(page, "Send the invoices")).toBeVisible();
  const id = sqlRows(`select id from public.items where account_id = ${owner(email)} and title = 'Send the invoices'`)[0].id as string;

  const ctx = await browser.newContext({ timezoneId: "Pacific/Auckland" });
  const other = await ctx.newPage();
  await signInNewAccount(other, "cal-iso-b");
  await other.goto(THREE);
  await expect(days(other)).toHaveCount(3);
  await expect(main(other)).not.toContainText("Send the invoices");
  await expect(main(other)).toContainText("Nothing due in these 3 days.");
  // B cannot open A's task page either, so there is no block of A's to move.
  await other.goto(`/items/${id}`);
  await expect(other.locator("body")).not.toContainText("Send the invoices");
  await ctx.close();
  expect(dueOf(email, "Send the invoices")).toEqual({ due_date: WED, due_time: "09:30:00" });
});

test("no sideways scrolling at 390, 320 and 1440, in either view, light and dark, with long text", async ({ page }) => {
  const email = await signInNewAccount(page, "cal-width");
  seedProjects(email, [{ name: "A project with a very long name that must wrap inside its block", color: "violet" }]);
  seed(email, [
    { title: "W".repeat(150), date: WED, project: "A project with a very long name that must wrap inside its block", priority: "high", time: "08:00", kind: "reminder" },
    { title: "A long title with several ordinary words that should wrap inside the narrow day column nicely", date: WED, priority: "medium", done: true },
    { title: "Late with a long long title that goes on and on and on", date: "2020-02-02" },
    ...Array.from({ length: 6 }, (_, i) => ({ title: `Crowd ${i + 1}`, date: "2031-03-13" })),
  ]);
  for (const width of [390, 320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.context().addCookies([{ name: "hq-theme", value: theme, url: "http://localhost:3102" }]);
      for (const path of [THREE, WEEK]) {
        await page.goto(path);
        await settle(page);
        await noSideways(page, width, `${theme} ${width} ${path}`);
        await moveSummary(page, "W".repeat(150)).click();
        await noSideways(page, width, `${theme} ${width} ${path} with the panel open`);
      }
    }
  }
});

test("computer: the days sit side by side in equal columns, and on a phone they stack", async ({ page }) => {
  await withSample(page, "cal-layout");
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [path, count] of [[THREE, 3], [WEEK, 7]] as const) {
    await page.goto(path);
    await expect(days(page)).toHaveCount(count);
    await expect(days(page).last()).toBeVisible();
    const boxes = await days(page).evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
    expect(new Set(boxes.map((b) => Math.round(b.y))).size, "one row").toBe(1);
    expect(Math.max(...boxes.map((b) => b.width)) - Math.min(...boxes.map((b) => b.width))).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(WEEK);
  await expect(days(page).last()).toBeVisible();
  const boxes = await days(page).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().y));
  for (let i = 1; i < boxes.length; i++) expect(boxes[i]).toBeGreaterThan(boxes[i - 1]);
});

// Contrast between a text colour and the colour behind it, as WCAG measures it.
async function contrast(el: Locator): Promise<number> {
  return el.evaluate((node) => {
    const channels = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 4).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    let bg = [255, 255, 255];
    for (let n: Element | null = node; n; n = n.parentElement) {
      const c = channels(getComputedStyle(n).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] > 0.99)) {
        bg = c.slice(0, 3);
        break;
      }
    }
    const fg = channels(getComputedStyle(node).color).slice(0, 3);
    const [a, b] = [lum(fg), lum(bg)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

test("light and dark are both readable, and the screen follows the chosen theme", async ({ page }) => {
  const email = await withSample(page, "cal-theme");
  seed(email, [{ title: "Old business", date: "2020-06-10" }]);
  await page.setViewportSize({ width: 1440, height: 900 });
  const grounds: string[] = [];
  for (const theme of ["light", "dark"]) {
    await page.context().addCookies([{ name: "hq-theme", value: theme, url: "http://localhost:3102" }]);
    await page.goto(WEEK);
    grounds.push(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
    const invoices = blockIn(page, "Send the invoices");
    const done = blockIn(page, "Finished brochure");
    const late = blockIn(page, "Old business");
    for (const target of [
      invoices.locator(".cal-title"),
      invoices.locator(".cal-project"),
      invoices.locator(".cal-prio"),
      invoices.locator(".cal-time"),
      blockIn(page, "Call the printer").locator(".cal-tag"),
      done.locator(".cal-done"),
      done.locator(".cal-title"),
      late.locator(".cal-due"),
      invoices.locator("summary"),
      page.locator(".cal-overdue-word"),
      page.locator(".cal-count"),
      day(page, WED).locator("h3 span").first(),
      heading(page, "Mar 10 – 16, 2031"),
    ]) {
      expect(await contrast(target), `${theme}: ${await target.textContent()}`).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(grounds[0]).not.toBe(grounds[1]);
});

test("keyboard: every control is reached with Tab and shows a focus outline", async ({ page }) => {
  await withSample(page, "cal-focus");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(WEEK);
  await settle(page);
  const modes = page.getByRole("navigation", { name: "3 days or week" });
  const period = page.getByRole("navigation", { name: "Period" });
  const controls = [
    modes.getByRole("link", { name: "3 days" }),
    modes.getByRole("link", { name: "Week" }),
    period.getByRole("link", { name: "Previous" }),
    period.getByRole("link", { name: "Today" }),
    period.getByRole("link", { name: "Next" }),
    day(page, WED).getByRole("link", { name: "Send the invoices" }),
    moveSummary(page, "Send the invoices"),
  ];
  for (const control of controls) {
    let found = false;
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    for (let i = 0; i < 120 && !found; i++) {
      await page.keyboard.press("Tab");
      found = await control.evaluate((el) => el === document.activeElement);
    }
    expect(found, `Tab reaches ${await control.textContent()}`).toBe(true);
    const outline = await control.evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
    });
    expect(outline.style).not.toBe("none");
    expect(outline.width).toBeGreaterThanOrEqual(2);
  }
  // Enter on a focused link follows it.
  await controls[2].focus();
  await page.keyboard.press("Enter");
  await expect(heading(page, "Mar 3 – 9, 2031")).toBeVisible();
});

test("phone: the bar's targets are comfortable to touch", async ({ page }) => {
  await withSample(page, "cal-targets");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(THREE);
  for (const name of ["Previous", "Next", "Today", "3 days", "Week"]) {
    const box = await page.getByRole("link", { name }).first().boundingBox();
    expect(box!.height, name).toBeGreaterThanOrEqual(40);
  }
});

test("the calendar runs under the content policy without violations", async ({ page }) => {
  await withSample(page, "cal-csp");
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = seen;
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    for (const path of [THREE, WEEK, "/calendar"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      if (path !== "/calendar") await moveSummary(page, "Send the invoices").click();
      expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp), `${path} ${size.width}`).toEqual([]);
      // No inline styles in the calendar itself (Next sets its own on its route announcer, from script).
      expect(await page.locator("#main [style], #main[style]").count(), `${path} inline styles`).toBe(0);
    }
  }
});

test("signed-out visits go to sign-in", async ({ page }) => {
  await page.goto(THREE);
  await expect(page).toHaveURL(/\/sign-in$/);
});

// Plan slice 46 (spec P56, check 116): frozen day names, state words, and the board's side panel.
test("the day names stay put while the days scroll; a state set in the calendar's panel shows on the board, and back (check 116)", async ({ page }) => {
  // Forty rows are seeded one statement at a time, which is slow beside other tests.
  test.setTimeout(90_000);
  const email = await signInNewAccount(page, "cal-panel");
  seed(email, [
    ...Array.from({ length: 30 }, (_, i) => ({ title: `Busy day task ${String(i + 1).padStart(2, "0")}`, date: WED })),
    { title: "Order the fabric", date: "2031-03-11" },
    { title: "Sew the kite", date: "2031-03-13" },
  ]);
  const id = (title: string) => `(select id from public.items where account_id = ${owner(email)} and title = ${sqlText(title)})`;
  localSql(`insert into public.item_waits (account_id, item_id, waits_on_id) values (${owner(email)}, ${id("Sew the kite")}, ${id("Order the fabric")})`);
  await page.goto(WEEK);
  await settle(page);

  // Scroll the days: every day's name stays where it was, and the page itself does not move.
  const names = async () => Promise.all([WED, "2031-03-11", "2031-03-13"].map(async (d) => (await day(page, d).getByRole("heading").boundingBox())!.y));
  const before = await names();
  const scroller = page.locator(".cal-days");
  expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(blockIn(page, "Busy day task 30")).toBeInViewport();
  expect(await names()).toEqual(before);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await scroller.evaluate((el) => el.scrollTo(0, 0));

  // Each task says its state in words.
  await expect(blockIn(page, "Sew the kite")).toContainText("Waiting");
  await expect(blockIn(page, "Order the fabric")).toContainText("Ready");

  // The title opens the same side panel as the board. Start the waiting task from it.
  await blockIn(page, "Sew the kite").getByRole("link", { name: "Sew the kite" }).click();
  const panel = page.getByRole("complementary", { name: "Task details: Sew the kite" });
  await expect(panel.getByRole("region", { name: /^Waiting on/ }).getByRole("link", { name: "Order the fabric" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Open task" })).toHaveAttribute("href", /\/items\/[0-9a-f-]{36}$/);
  await panel.getByRole("button", { name: "Start anyway" }).click();
  await expect(status(page)).toHaveText("Moved “Sew the kite” to Doing. It still waits on 1 task.");
  await expect(blockIn(page, "Sew the kite")).toContainText("Doing");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);

  // The board shows it under Doing.
  await page.getByRole("navigation", { name: "View" }).getByRole("link", { name: "Board" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
  const doing = page.getByRole("region", { name: /^Doing/ });
  await expect(doing.getByRole("listitem").filter({ hasText: "Sew the kite" })).toBeVisible();

  // And the other way round: finish the blocker on the board, and the calendar says Done.
  await page.getByRole("button", { name: "Move “Order the fabric” to Done", exact: true }).click();
  await expect(page.getByRole("region", { name: /^Done/ }).getByRole("listitem").filter({ hasText: "Order the fabric" })).toBeVisible();
  // The board says Saving until the move has landed; leave once it stops saying so.
  await expect(page.getByText("Saving", { exact: true })).toHaveCount(0);
  await page.goto(WEEK);
  await expect(blockIn(page, "Order the fabric")).toContainText("Done");
  await expect(blockIn(page, "Sew the kite")).toContainText("Doing");
});

test("on a phone the name of the day being read stays at the top while the page scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const email = await signInNewAccount(page, "cal-phone-sticky");
  seed(email, Array.from({ length: 20 }, (_, i) => ({ title: `Long day task ${i + 1}`, date: WED })));
  await page.goto(THREE);
  await settle(page);
  await blockIn(page, "Long day task 12").scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);
  const name = day(page, WED).getByRole("heading");
  await expect(name).toBeInViewport();
  expect((await name.boundingBox())!.y).toBeLessThan(5);
  await noSideways(page, 390, "phone calendar");
});

// Fix after the first independent check of slices 42 to 48.
test("a calendar left open shows a change made elsewhere when its tab is returned to (spec P56)", async ({ page }) => {
  const email = await signInNewAccount(page, "cal-return");
  seed(email, [{ title: "Order the fabric", date: "2031-03-11" }]);
  await page.goto(WEEK);
  await settle(page);
  await expect(blockIn(page, "Order the fabric")).toContainText("Ready");
  localSql(`update public.items set state = 'doing', due_date = '2031-03-13' where account_id = ${owner(email)}`);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(day(page, "2031-03-13").locator(".cal-block").filter({ hasText: "Order the fabric" })).toContainText("Doing");
  await expect(day(page, "2031-03-11").locator(".cal-block")).toHaveCount(0);
});

// Fix after the recheck: Back must not show the calendar as it was.
test("going back to the calendar with the Back button shows a change made elsewhere", async ({ page }) => {
  const email = await signInNewAccount(page, "cal-back");
  seed(email, [{ title: "Order the fabric", date: "2031-03-11" }]);
  await page.goto(WEEK);
  await settle(page);
  await blockIn(page, "Order the fabric").getByRole("link", { name: "Order the fabric" }).click();
  await page.getByRole("complementary", { name: "Task details: Order the fabric" }).getByRole("link", { name: "Open task" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Order the fabric" })).toBeVisible();
  localSql(`update public.items set state = 'doing', due_date = '2031-03-13' where account_id = ${owner(email)}`);
  await page.goBack();
  await expect(day(page, "2031-03-13").locator(".cal-block").filter({ hasText: "Order the fabric" })).toContainText("Doing");
  await expect(day(page, "2031-03-11").locator(".cal-block")).toHaveCount(0);
});
