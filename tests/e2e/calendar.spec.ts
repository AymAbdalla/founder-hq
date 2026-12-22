import { expect, test, type Locator, type Page } from "@playwright/test";
import { localSql, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slice 28: the calendar at /calendar. Items on their due date in a month and a week
// view, on a computer and a phone. The address decides what shows.

// A zone far from UTC, so "today" must come from the browser's time zone, not the server's.
test.use({ timezoneId: "Pacific/Auckland" });

// March 2031 starts on a Saturday, so its grid runs Mon 24 Feb to Sun 6 Apr (six weeks), and
// the week of Wed 12 March is Mon 10 to Sun 16.
const MARCH = "/calendar?view=month&date=2031-03-15";
const WEEK = "/calendar?view=week&date=2031-03-12";

type Seed = { title: string; date?: string; time?: string; kind?: string; done?: boolean };

function seed(email: string, rows: Seed[]) {
  const owner = `(select id from auth.users where email = ${sqlText(email)})`;
  const values = rows
    .map(
      (r) =>
        `(${owner}, ${sqlText(r.title)}, ${r.date ? sqlText(r.date) : "null"}, ${r.time ? sqlText(r.time) : "null"}, ${sqlText(r.kind ?? "todo")}, ${r.done ? "now()" : "null"})`,
    )
    .join(",");
  localSql(`insert into public.items (account_id, title, due_date, due_time, kind, done_at) values ${values}`);
}

const SAMPLE: Seed[] = [
  { title: "Send the invoices", date: "2031-03-12", time: "09:30" },
  { title: "Plan the offsite", date: "2031-03-12" },
  { title: "Call the printer", date: "2031-03-12", time: "14:00", kind: "reminder" },
  { title: "Finished brochure", date: "2031-03-13", done: true },
  { title: "Renew the old licence", date: "2020-06-10" },
  { title: "Someday idea", kind: "idea" },
  { title: "Outside item", date: "2031-02-26" },
  ...[1, 2, 3, 4, 5].map((n) => ({ title: `Crowd ${n}`, date: "2031-03-20" })),
];

const main = (page: Page) => page.getByRole("main");
const cell = (page: Page, date: string) => page.locator(`td[data-date="${date}"]`);
const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 2, name });

const browserDate = (page: Page) => page.evaluate(() => new Date().toLocaleDateString("en-CA"));

async function withSample(page: Page, label: string) {
  const email = await signInNewAccount(page, label);
  seed(email, SAMPLE);
  return email;
}

async function noSideways(page: Page, width: number, where: string) {
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll, where).toBeLessThanOrEqual(width);
}

test("the month shows items on their due date, by time, with marks in words", async ({ page }) => {
  await withSample(page, "cal-month");
  await page.goto(MARCH);
  await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
  await expect(heading(page, "March 2031")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "View", exact: true }).getByRole("link", { name: "Calendar" })).toHaveAttribute("aria-current", "page");

  const day = cell(page, "2031-03-12");
  await expect(day.getByRole("link")).toHaveText(["12", "Send the invoices", "Call the printer", "Plan the offsite"]);
  await expect(day).toContainText("09:30");
  await expect(day).toContainText("Reminder");
  await expect(cell(page, "2031-03-11")).not.toContainText("Send the invoices");
  await expect(day.getByRole("link", { name: "Send the invoices" })).toHaveAttribute("href", /^\/items\/[0-9a-f-]{36}$/);

  const done = cell(page, "2031-03-13");
  await expect(done).toContainText("Finished brochure");
  await expect(done).toContainText("Done");
  await expect(day).not.toContainText("Done");

  // An item with no date is nowhere on the calendar.
  await expect(main(page)).not.toContainText("Someday idea");
  // The days of the next and the last month that fill the grid are muted, and still show their items.
  await expect(cell(page, "2031-02-26")).toContainText("Outside item");
  await expect(cell(page, "2031-02-26")).toHaveAttribute("data-outside", "true");
  await expect(day).not.toHaveAttribute("data-outside", "true");
});

test("an open item that is late is marked Overdue in words", async ({ page }) => {
  await withSample(page, "cal-overdue");
  await page.goto("/calendar?view=month&date=2020-06-15");
  await expect(heading(page, "June 2020")).toBeVisible();
  await expect(cell(page, "2020-06-10")).toContainText("Renew the old licence");
  await expect(cell(page, "2020-06-10")).toContainText("Overdue");
  await page.goto("/calendar?view=week&date=2020-06-10");
  await expect(heading(page, "Jun 8 – 14, 2020")).toBeVisible();
  await expect(page.getByRole("region", { name: "Wednesday, June 10, 2020" })).toContainText("Overdue");
  // Not overdue while it is in the future, and not when done.
  await page.goto(WEEK);
  await expect(main(page)).not.toContainText("Overdue");
});

test("the week lists every item of each day, with no truncation", async ({ page }) => {
  await withSample(page, "cal-week");
  await page.goto(WEEK);
  await expect(heading(page, "Mar 10 – 16, 2031")).toBeVisible();
  const view = page.getByRole("navigation", { name: "Month or week" });
  await expect(view.getByRole("link", { name: "Week" })).toHaveAttribute("aria-current", "page");
  await expect(view.getByRole("link", { name: "Month" })).not.toHaveAttribute("aria-current", /.*/);

  const wed = page.getByRole("region", { name: "Wednesday, March 12, 2031" });
  await expect(wed.getByRole("listitem")).toHaveCount(3);
  await expect(wed.getByRole("listitem").nth(0)).toContainText("09:30");
  await expect(wed.getByRole("listitem").nth(0)).toContainText("Send the invoices");
  await expect(wed.getByRole("listitem").nth(1)).toContainText("Reminder");
  await expect(wed.getByRole("listitem").nth(2)).toContainText("Plan the offsite");
  await expect(page.getByRole("region", { name: "Thursday, March 13, 2031" })).toContainText("Done");
  await expect(page.getByRole("region", { name: "Monday, March 10, 2031" })).toContainText("Nothing due");
  await expect(main(page)).not.toContainText("Someday idea");
  await expect(main(page)).not.toContainText("Crowd");
});

test("Previous, Next and Today are links that move the period and change the heading", async ({ page }) => {
  await withSample(page, "cal-nav");
  await page.goto(MARCH);
  const nav = page.getByRole("navigation", { name: "Period" });
  await nav.getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL(/view=month&date=2031-02-15/);
  await expect(heading(page, "February 2031")).toBeVisible();
  await nav.getByRole("link", { name: "Next" }).click();
  await nav.getByRole("link", { name: "Next" }).click();
  await expect(heading(page, "April 2031")).toBeVisible();

  await page.goto(WEEK);
  await nav.getByRole("link", { name: "Next" }).click();
  await expect(heading(page, "Mar 17 – 23, 2031")).toBeVisible();
  await nav.getByRole("link", { name: "Previous" }).click();
  await nav.getByRole("link", { name: "Previous" }).click();
  await expect(heading(page, "Mar 3 – 9, 2031")).toBeVisible();

  // Switching between Month and Week keeps the date.
  const view = page.getByRole("navigation", { name: "Month or week" });
  await view.getByRole("link", { name: "Month" }).click();
  await expect(heading(page, "March 2031")).toBeVisible();

  // Today goes back to the browser's own today, in the browser's own zone.
  await nav.getByRole("link", { name: "Today" }).click();
  const today = await browserDate(page);
  const month = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  await expect(heading(page, month)).toBeVisible();
});

test("a day with more than three items shows +N more, which opens that week", async ({ page }) => {
  await withSample(page, "cal-more");
  await page.goto(MARCH);
  const day = cell(page, "2031-03-20");
  await expect(day.getByRole("link", { name: /^Crowd/ })).toHaveCount(3);
  await day.getByRole("link", { name: "+2 more" }).click();
  await expect(page).toHaveURL(/view=week&date=2031-03-20/);
  await expect(heading(page, "Mar 17 – 23, 2031")).toBeVisible();
  await expect(page.getByRole("region", { name: "Thursday, March 20, 2031" }).getByRole("listitem")).toHaveCount(5);
});

test("today is decided by the browser's time zone and its cell is marked", async ({ page }) => {
  await signInNewAccount(page, "cal-today");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const today = await browserDate(page);
  await page.goto("/calendar");
  const marked = page.locator('[aria-current="date"]');
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveAttribute("data-date", today);
  await expect(marked).toHaveAttribute("data-today", "true");
  await expect(marked).toContainText("Today");
  await page.goto("/calendar?view=week");
  await expect(page.locator('[aria-current="date"]')).toHaveCount(1);
  await expect(page.locator('[aria-current="date"]')).toHaveAttribute("data-date", today);
});

test("an empty period says so in words", async ({ page }) => {
  await signInNewAccount(page, "cal-empty");
  await page.goto("/calendar?view=month&date=2031-03-15");
  await expect(main(page)).toContainText("Nothing due this month. Items show here on their due date.");
  await page.goto("/calendar?view=week&date=2031-03-15");
  await expect(main(page)).toContainText("Nothing due this week. Items show here on their due date.");
});

test("items of an archived project stay off the calendar", async ({ page }) => {
  const email = await signInNewAccount(page, "cal-archived");
  const owner = `(select id from auth.users where email = ${sqlText(email)})`;
  localSql(`with p as (insert into public.projects (account_id, name, status) values (${owner}, 'Shelved', 'archived') returning id)
    insert into public.items (account_id, project_id, title, due_date) select ${owner}, id, 'Hidden away', '2031-03-12' from p`);
  localSql(`insert into public.items (account_id, title, due_date) values (${owner}, 'Visible one', '2031-03-12')`);
  await page.goto(MARCH);
  await expect(cell(page, "2031-03-12")).toContainText("Visible one");
  await expect(main(page)).not.toContainText("Hidden away");
});

test("a bad view or date in the address falls back to the month of today", async ({ page }) => {
  await signInNewAccount(page, "cal-fallback");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const today = await browserDate(page);
  const month = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  for (const bad of ["?view=year&date=2031-02-30", "?view=&date=soon", "?date=2031-13-01&view=%3Cscript%3E", "?view=week&view=month&date="]) {
    await page.goto(`/calendar${bad}`);
    if (bad.startsWith("?view=week")) {
      await expect(page.getByRole("navigation", { name: "Month or week" }).getByRole("link", { name: "Week" })).toHaveAttribute("aria-current", "page");
      continue;
    }
    await expect(heading(page, month), bad).toBeVisible();
    await expect(page.getByRole("table", { name: month })).toBeVisible();
  }
  // A good date with a bad view keeps the date; a bad date with a good view keeps the view.
  await page.goto("/calendar?view=nope&date=2031-03-15");
  await expect(heading(page, "March 2031")).toBeVisible();
  await page.goto("/calendar?view=week&date=2031-02-30");
  await expect(page.getByRole("navigation", { name: "Month or week" }).getByRole("link", { name: "Week" })).toHaveAttribute("aria-current", "page");
  // Dates far outside the supported years are held inside them.
  await page.goto("/calendar?view=month&date=9999-12-31");
  await expect(heading(page, "December 2100")).toBeVisible();
});

test("the month is a table a screen reader can navigate", async ({ page }) => {
  await withSample(page, "cal-table");
  await page.goto(MARCH);
  const table = page.getByRole("table", { name: "March 2031" });
  await expect(table.getByRole("columnheader")).toHaveText(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  await expect(table.getByRole("columnheader").first()).toHaveAttribute("abbr", "Monday");
  await expect(table.getByRole("row")).toHaveCount(7); // header + six weeks
  await expect(table.getByRole("cell")).toHaveCount(42);
  // Every day cell is named with its whole date.
  await expect(table.getByRole("cell", { name: /^Wednesday, March 12, 2031/ })).toBeVisible();
  await expect(table.getByRole("cell", { name: /^Sunday, April 6, 2031/ })).toBeVisible();
  await expect(table.getByRole("cell", { name: /^Wednesday, March 12, 2031/ })).toContainText("Send the invoices");
});

test("phone: the month is a compact grid with counts, and a chosen day lists its items below", async ({ page }) => {
  await withSample(page, "cal-phone-month");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(MARCH);
  const table = page.getByRole("table", { name: "March 2031" });
  await expect(table).toBeVisible();
  // Titles are not in the grid on a phone: each day is a link that says how many items it holds.
  await expect(table.getByText("Send the invoices")).toBeHidden();
  const wed = table.getByRole("link", { name: "Wednesday, March 12, 2031, 3 items" });
  await expect(wed).toBeVisible();
  await expect(table.getByRole("link", { name: "Friday, March 14, 2031, no items" })).toBeVisible();
  await expect(table.getByRole("link", { name: "Thursday, March 13, 2031, 1 item" })).toBeVisible();
  await noSideways(page, 390, "month grid at 390");

  // Before a choice the day in the address is selected.
  const list = page.getByRole("region", { name: "Saturday, March 15, 2031" });
  await expect(list).toContainText("Nothing due");
  await wed.click();
  await expect(page).toHaveURL(/view=month&date=2031-03-12/);
  const chosen = page.getByRole("region", { name: "Wednesday, March 12, 2031" });
  await expect(chosen.getByRole("heading", { level: 3, name: "Wednesday, March 12, 2031" })).toBeVisible();
  await expect(chosen.getByRole("link")).toHaveText(["Send the invoices", "Call the printer", "Plan the offsite"]);
  await expect(chosen.getByRole("link", { name: "Send the invoices" })).toBeVisible();
  await expect(table.getByRole("link", { name: /Wednesday, March 12, 2031/ })).toHaveAttribute("aria-current", "true");
  await noSideways(page, 390, "month list at 390");
});

test("phone: the week is a list with a section for each day", async ({ page }) => {
  await withSample(page, "cal-phone-week");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(WEEK);
  await expect(main(page).getByRole("heading", { level: 3 })).toHaveCount(7);
  await expect(page.getByRole("region", { name: "Wednesday, March 12, 2031" }).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("region", { name: "Tuesday, March 11, 2031" })).toContainText("Nothing due");
  await expect(page.getByRole("link", { name: "Send the invoices" })).toBeVisible();
  await noSideways(page, 390, "week at 390");
});

test("no sideways scrolling at 390 and 320, in either view, light and dark", async ({ page }) => {
  await withSample(page, "cal-width");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    for (const theme of ["light", "dark"]) {
      await page.context().addCookies([{ name: "hq-theme", value: theme, url: "http://localhost:3100" }]);
      for (const path of [MARCH, WEEK, "/calendar?view=month&date=2031-03-20", "/calendar?view=month&date=2031-03-12"]) {
        await page.goto(path);
        await noSideways(page, width, `${theme} ${width} ${path}`);
      }
    }
  }
});

test("computer: nothing scrolls sideways at 1440 and the grid fills the width", async ({ page }) => {
  await withSample(page, "cal-wide");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(MARCH);
  await noSideways(page, 1440, "month at 1440");
  const table = page.getByRole("table", { name: "March 2031" });
  await expect(table.getByText("Send the invoices")).toBeVisible();
  // Seven equal columns.
  const widths = await table.getByRole("columnheader").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(2);
  await page.goto(WEEK);
  await noSideways(page, 1440, "week at 1440");
  const left = await page.getByRole("region", { name: "Monday, March 10, 2031" }).boundingBox();
  const right = await page.getByRole("region", { name: "Sunday, March 16, 2031" }).boundingBox();
  expect(right!.y, "the seven days sit side by side").toBeCloseTo(left!.y, 0);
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
  await withSample(page, "cal-theme");
  await page.setViewportSize({ width: 1440, height: 900 });
  const grounds: string[] = [];
  for (const theme of ["light", "dark"]) {
    await page.context().addCookies([{ name: "hq-theme", value: theme, url: "http://localhost:3100" }]);
    await page.goto(MARCH);
    grounds.push(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
    const day = cell(page, "2031-03-12");
    for (const target of [
      day.getByRole("link", { name: "Send the invoices" }),
      day.locator("[data-mark], .cal-time").first(),
      cell(page, "2031-02-26").getByRole("link", { name: "Outside item" }),
      cell(page, "2031-03-13").locator("[data-mark]").first(),
      page.locator('td[data-date="2031-02-27"] .cal-num').first(),
      heading(page, "March 2031"),
    ]) {
      expect(await contrast(target), `${theme}: ${await target.textContent()}`).toBeGreaterThanOrEqual(4.5);
    }
    await page.goto(WEEK);
    await expect(page.getByRole("region", { name: "Thursday, March 13, 2031" }).locator("[data-mark]").first()).toBeVisible();
    expect(await contrast(page.getByRole("region", { name: "Thursday, March 13, 2031" }).locator("[data-mark]").first())).toBeGreaterThanOrEqual(4.5);
  }
  expect(grounds[0]).not.toBe(grounds[1]);
});

test("keyboard: every control is reached with Tab and shows a focus outline", async ({ page }) => {
  await withSample(page, "cal-keys");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(MARCH);
  const controls = [
    page.getByRole("navigation", { name: "Month or week" }).getByRole("link", { name: "Month" }),
    page.getByRole("navigation", { name: "Month or week" }).getByRole("link", { name: "Week" }),
    page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "Previous" }),
    page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "Today" }),
    page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "Next" }),
    cell(page, "2031-03-12").getByRole("link", { name: "Send the invoices" }),
    cell(page, "2031-03-20").getByRole("link", { name: "+2 more" }),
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
  await expect(heading(page, "February 2031")).toBeVisible();
});

test("phone: targets are comfortable to touch", async ({ page }) => {
  await withSample(page, "cal-targets");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(MARCH);
  const table = page.getByRole("table", { name: "March 2031" });
  for (const name of [/Wednesday, March 12, 2031/, /Friday, March 14, 2031/]) {
    const box = await table.getByRole("link", { name }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(40);
    expect(box!.width).toBeGreaterThanOrEqual(40);
  }
  for (const name of ["Previous", "Next", "Today", "Month", "Week"]) {
    const box = await page.getByRole("link", { name }).first().boundingBox();
    expect(box!.height, name).toBeGreaterThanOrEqual(36);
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
    for (const path of [MARCH, WEEK, "/calendar"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp), `${path} ${size.width}`).toEqual([]);
      // No inline styles in the calendar itself (Next sets its own on its route announcer, from script).
      expect(await page.locator("#main [style], #main[style]").count(), `${path} inline styles`).toBe(0);
    }
  }
});

test("signed-out visits go to sign-in", async ({ page }) => {
  await page.goto(MARCH);
  await expect(page).toHaveURL(/\/sign-in$/);
});
