import { expect, test, type Locator, type Page } from "@playwright/test";
import { localSql, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";
import { openProjectMore } from "../support/project-page";

// Plan slice 8: the views. Spec 3.4 (done-work grid), P14 to P20; checks 5, 13 (Everything
// part), 22 to 25, 27, 28 (keyboard part) and 61. VoiceOver (the rest of 28) is a manual run.

test.use({ timezoneId: "Europe/Berlin" });

const addBox = (page: Page) => page.getByRole("form", { name: "Add an item" });
const group = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const row = (scope: Locator, title: string) => scope.getByRole("listitem").filter({ hasText: title });

async function addItem(page: Page, item: { title: string; kind?: string; project?: string; date?: string }) {
  const box = addBox(page);
  await box.getByLabel("New item").fill(item.title);
  if (item.kind) await box.getByLabel("Kind").selectOption({ label: item.kind });
  if (item.project) await box.getByLabel("Project").selectOption({ label: item.project });
  if (item.date) await box.getByLabel("Date").fill(item.date);
  await box.getByRole("button", { name: "Add" }).click();
  await expect(box.getByRole("status")).toContainText(`Added “${item.title}”`);
}

async function newProject(page: Page, name: string) {
  await page.goto("/projects/new");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return new URL(page.url()).pathname;
}

async function addNotes(page: Page, scope: Locator, title: string, notes: string) {
  await row(scope, title).getByRole("link", { name: title, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const form = page.getByRole("form", { name: "Edit item" });
  await form.getByLabel("Notes").fill(notes);
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByRole("status")).toHaveText("Saved.");
}

const browserDate = (page: Page, daysAhead = 0) =>
  page.evaluate((n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.toLocaleDateString("en-CA");
  }, daysAhead);

const everything = (page: Page) => group(page, "Items");
async function showEverything(page: Page, f: { q?: string; kind?: string; status?: string; project?: string }) {
  const form = page.getByRole("search", { name: "Filter items" });
  await form.getByRole("searchbox", { name: "Search items" }).fill(f.q ?? "");
  await form.getByLabel("Kind").selectOption({ label: f.kind ?? "All kinds" });
  await form.getByLabel("Status").selectOption({ label: f.status ?? "Open and done" });
  await form.getByLabel("Project").selectOption({ label: f.project ?? "All projects" });
  await form.getByRole("button", { name: "Show" }).click();
  await page.waitForURL(/\/everything\?/);
}

test("each view says what to do next on a brand-new account (check 22)", async ({ page }) => {
  await signInNewAccount(page, "views-empty");
  await expect(page.getByText("You have no projects or items yet.")).toBeVisible();
  await page.goto("/inbox");
  await expect(page.getByText("Inbox is empty. Anything you add without a project lands here.")).toBeVisible();
  await page.goto("/projects");
  await expect(page.getByText("No projects yet.")).toBeVisible();
  await page.goto("/everything");
  await expect(page.getByRole("heading", { level: 1, name: "Everything" })).toBeVisible();
  await expect(page.getByText("Nothing here yet. Add items from Today, the Inbox or a project.")).toBeVisible();
});

test("an item due yesterday is overdue in Today; a dateless idea is only in Everything (check 23)", async ({ page }) => {
  await signInNewAccount(page, "views-today");
  await newProject(page, "Weekend Hauling");
  await page.goto("/");
  await addItem(page, { title: "Send the Friday invoices", project: "Weekend Hauling", date: await browserDate(page, -1) });
  await addItem(page, { title: "Offer gift cards", kind: "Idea", project: "Weekend Hauling" });
  // Today is cards: the project's card counts one overdue item (not the idea) and names it.
  const card = page.getByRole("link", { name: "Weekend Hauling: 1 overdue" });
  await expect(card).toContainText("Send the Friday invoices");
  await page.reload();
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: "Offer gift cards" })).toHaveCount(0);
  await card.click();
  // A project card opens on Start here (slice 45): the overdue item, with its reason in words.
  await expect(row(group(page, "Start here"), "Send the Friday invoices")).toContainText("Overdue");
  // The idea is not suggested and not counted. It is only inside the closed "All open tasks"
  // group, which lists every open item of the project (check 115).
  await expect(group(page, "Start here")).not.toContainText("Offer gift cards");
  await expect(page.getByText("Offer gift cards")).toBeHidden();
  await page.goto("/everything");
  await expect(row(everything(page), "Offer gift cards")).toBeVisible();
});

test("assigning an Inbox item to a project moves it there (check 24)", async ({ page }) => {
  await signInNewAccount(page, "views-assign");
  const projectPage = await newProject(page, "Orbit");
  await page.goto("/inbox");
  await addItem(page, { title: "Sketch the onboarding" });
  const item = row(group(page, "To sort"), "Sketch the onboarding");
  await item.getByLabel("Move “Sketch the onboarding” to").selectOption({ label: "Orbit" });
  await item.getByRole("button", { name: "Move “Sketch the onboarding”" }).click();
  await expect(row(group(page, "To sort"), "Sketch the onboarding")).toHaveCount(0);
  await page.goto(projectPage);
  await expect(row(group(page, "To-dos and reminders"), "Sketch the onboarding")).toBeVisible();
});

test("Everything searches notes, and each filter narrows the list (check 25)", async ({ page }) => {
  await signInNewAccount(page, "views-everything");
  const fieldnotes = await newProject(page, "Fieldnotes");
  await addItem(page, { title: "Import old bookmarks" });
  await addItem(page, { title: "Reading streaks", kind: "Idea" });
  await addNotes(page, page.getByRole("main"), "Import old bookmarks", "Check the pinboard export too");
  await page.goto(fieldnotes);
  await addItem(page, { title: "Ship the share sheet", kind: "Feature" });
  await page.getByRole("checkbox", { name: "Done: Ship the share sheet" }).check();
  await expect(row(group(page, "Recently done"), "Ship the share sheet")).toBeVisible();
  await page.goto("/inbox");
  await addItem(page, { title: "Renew the domain" });

  await page.goto("/everything");
  await expect(everything(page).getByRole("listitem")).toHaveCount(4);
  await showEverything(page, { q: "pinboard" });
  await expect(everything(page).getByRole("listitem")).toHaveText([/Import old bookmarks/]);
  await showEverything(page, { kind: "Idea" });
  await expect(everything(page).getByRole("listitem")).toHaveText([/Reading streaks/]);
  await showEverything(page, { status: "Done" });
  await expect(everything(page).getByRole("listitem")).toHaveText([/Ship the share sheet/]);
  await showEverything(page, { project: "Inbox" });
  await expect(everything(page).getByRole("listitem")).toHaveText([/Renew the domain/]);
  await showEverything(page, { q: "zzz-nothing" });
  await expect(page.getByText("No items match these filters.")).toBeVisible();
});

test("an archived project's items are hidden from Today and found in Everything with the archived filter (check 13)", async ({ page }) => {
  await signInNewAccount(page, "views-archived");
  await newProject(page, "Old Shop");
  await addItem(page, { title: "Return the shop keys", date: await browserDate(page) });
  await newProject(page, "New Shop");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Old Shop: 1 due today" })).toContainText("Return the shop keys");

  await page.getByRole("navigation", { name: "Your projects" }).getByRole("link", { name: "Old Shop" }).click();
  await openProjectMore(page);
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("main").getByText("Return the shop keys")).toHaveCount(0);
  await page.goto("/everything");
  await expect(page.getByRole("main").getByText("Return the shop keys")).toHaveCount(0);
  await showEverything(page, { project: "Archived projects" });
  await expect(everything(page).getByRole("listitem")).toHaveText([/Return the shop keys/]);
});

test("ticking items done fills today's square, the year count and the numbers (check 61)", async ({ page }) => {
  await signInNewAccount(page, "views-grid");
  await newProject(page, "Little Radio");
  const today = await browserDate(page);
  await page.goto("/");
  for (const title of ["Record the intro", "Edit episode one", "Upload the trailer"]) {
    await addItem(page, { title, project: "Little Radio", date: today });
  }
  // The items are ticked on the project's card page; the grid is on Today.
  const tickOnCard = async (...titles: string[]) => {
    await page.getByRole("link", { name: /^Little Radio:/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Little Radio" })).toBeVisible();
    for (const title of titles) {
      await page.getByRole("checkbox", { name: `Done: ${title}` }).check();
      await expect(page.getByRole("checkbox", { name: `Done: ${title}` })).toHaveCount(0);
    }
    await page.goto("/");
  };
  const grid = page.getByRole("region", { name: "Done work" });
  const square = grid.locator("[data-today]");
  const month = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const monthRow = grid.getByRole("row").filter({ hasText: month });

  await expect(grid).toContainText("0 done in the last year");
  await expect(square).toHaveAttribute("data-l", "0");

  await tickOnCard("Record the intro");
  await expect(grid).toContainText("1 done in the last year");
  await expect(square).toHaveAttribute("data-l", "1");
  const numbers = grid.locator("details");
  const openNumbers = async () => {
    if (!(await numbers.evaluate((d) => (d as HTMLDetailsElement).open))) await grid.getByText("Show as numbers").click();
  };
  await openNumbers();
  await expect(monthRow.getByRole("cell").nth(1)).toHaveText("1");

  await tickOnCard("Edit episode one", "Upload the trailer");
  await expect(grid).toContainText("3 done in the last year");
  await expect(square).toHaveAttribute("data-l", "2");
  await expect(grid.getByRole("img")).toHaveAttribute("aria-label", /3 done in the last year\. Today: 3\./);
  await openNumbers();
  await expect(monthRow.getByRole("cell").nth(1)).toHaveText("3");

  // The text version names each day and its count, not only the month (spec P20; check S8-F2).
  const dayLabel = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  await expect(monthRow).toContainText(`${dayLabel}: 3`);
  await expect(grid.getByText("Days not listed had nothing done.")).toBeVisible();
});

test("a project's grid covers the whole year, and its 7-day strip names each day (check S8-F1, S8-F2)", async ({ page }) => {
  const email = await signInNewAccount(page, "views-project-year");
  const projectPage = await newProject(page, "Little Radio");
  const owner = `(select id from auth.users where email = ${sqlText(email)})`;
  // Done 200 days ago: older than 26 weeks, inside the year.
  localSql(`insert into public.items (account_id, project_id, title, done_at)
    values (${owner}, (select id from public.projects where account_id = ${owner}), 'Pilot episode', now() - interval '200 days')`);
  await addItem(page, { title: "Record the intro" });
  await page.getByRole("checkbox", { name: "Done: Record the intro" }).check();
  await expect(row(group(page, "Recently done"), "Record the intro")).toBeVisible();
  await page.goto(projectPage);
  await expect(page.getByRole("region", { name: "Done work" })).toContainText("2 done in the last year");

  // The 7-day strip is under the card once details are shown, and names each day (check S8-F2).
  const today = await browserDate(page);
  const dayLabel = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  await page.goto("/projects?details=1");
  const strip = page.getByRole("region", { name: "Projects" }).getByRole("img", { name: /Last 7 days/ });
  await expect(strip).toHaveAttribute("aria-label", new RegExp(`${dayLabel}: 1`));
  await expect(strip).toHaveAttribute("aria-label", /(\w{3} \d{1,2}: \d+[,.] ?){7}/);
});

test("project cards show the open count and next step; details show latest done and the last 7 days", async ({ page }) => {
  await signInNewAccount(page, "views-rows");
  await newProject(page, "Weekend Hauling");
  await addItem(page, { title: "Have an idea", kind: "Idea" });
  await addItem(page, { title: "Book the dump run", date: await browserDate(page, 2) });
  await addItem(page, { title: "Wash the truck" });
  await page.getByRole("checkbox", { name: "Done: Wash the truck" }).check();
  await expect(row(group(page, "Recently done"), "Wash the truck")).toBeVisible();

  await page.goto("/projects");
  const projectCard = page.getByRole("region", { name: "Projects" }).getByRole("link", { name: /^Weekend Hauling:/ });
  await expect(projectCard).toHaveAttribute("aria-label", "Weekend Hauling: 2 open, 1 with no date");
  await expect(projectCard.locator(".tc-top")).toHaveText("Book the dump run");

  // Latest done and the last 7 days are hidden until asked for, then hidden again.
  const list = page.getByRole("region", { name: "Projects" });
  await expect(list.getByRole("img", { name: /Last 7 days/ })).toHaveCount(0);
  await expect(list).not.toContainText("Wash the truck");
  // The control is a plain link, so the keyboard reaches and opens it.
  const show = page.getByRole("link", { name: "Show details" });
  await show.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/details=1/);
  const details = page.getByRole("group", { name: "Weekend Hauling details" });
  await expect(details).toContainText("Latest done: Wash the truck");
  await expect(details.getByRole("img", { name: /Last 7 days: done items on 1 of 7 days/ })).toBeVisible();
  // The details are not part of the card's link, and there is still one link per project.
  await expect(projectCard).not.toContainText("Wash the truck");
  await expect(list.getByRole("link")).toHaveCount(1);
  // Details stay on through a search and a status tab.
  await page.getByRole("searchbox", { name: "Find a project" }).fill("Weekend");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/details=1/);
  await expect(details).toContainText("Latest done: Wash the truck");
  await page.getByRole("link", { name: "Hide details" }).click();
  await expect(list.getByRole("img", { name: /Last 7 days/ })).toHaveCount(0);

  await projectCard.click();
  await expect(page.getByRole("heading", { level: 1, name: "Weekend Hauling" })).toBeVisible();
});

test("account B's searches never return account A's projects or items (check 5)", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await signInNewAccount(a, "views-iso-a");
  await newProject(a, "Secret Garden A");
  await addItem(a, { title: "Private chore of A" });

  const b = await (await browser.newContext()).newPage();
  await signInNewAccount(b, "views-iso-b");
  await newProject(b, "Visible B");
  await b.goto("/everything?q=Private+chore");
  await expect(b.getByText("Private chore of A")).toHaveCount(0);
  await b.goto("/everything?q=Secret");
  await expect(b.getByText(/Secret Garden A/)).toHaveCount(0);
  await b.goto("/projects?q=Secret");
  await expect(b.getByText("Secret Garden A")).toHaveCount(0);
});

test("adding and ticking an item works with the keyboard alone (check 28, keyboard part)", async ({ page }) => {
  await signInNewAccount(page, "views-keys");
  await newProject(page, "Orbit");
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  for (let i = 0; i < 10; i++) {
    if (await addBox(page).getByLabel("New item").evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(addBox(page).getByLabel("New item")).toBeFocused();
  await page.keyboard.type("Plan the launch week");
  await page.keyboard.press("Enter");
  await expect(addBox(page).getByRole("status")).toContainText("Added “Plan the launch week”");
  await expect(addBox(page).getByLabel("New item")).toBeFocused();

  // Today is cards: Tab to the "No project" card, open it, open its "No date" group, tick the item.
  const nextFocused = async (target: Locator, tries: number) => {
    for (let i = 0; i < tries; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) return;
      await page.keyboard.press("Tab");
    }
  };
  const card = page.getByRole("link", { name: /^No project:/ });
  await nextFocused(card, 60);
  await expect(card).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "No project" })).toBeVisible();
  const summary = page.locator("details.tc-fold summary", { hasText: "No date" });
  await nextFocused(summary, 60);
  await expect(summary).toBeFocused();
  await page.keyboard.press("Enter");
  const box = page.getByRole("checkbox", { name: "Done: Plan the launch week" });
  await nextFocused(box, 10);
  await expect(box).toBeFocused();
  await page.keyboard.press("Space");
  await expect(box).toHaveCount(0);
  await page.goto("/");
  await page.locator("details.tc-done summary").click();
  await expect(row(page.locator("details.tc-done"), "Plan the launch week")).toBeVisible();
});

test("at 400px no view scrolls sideways, in light and dark mode (check 27)", async ({ page }) => {
  await signInNewAccount(page, "views-phone");
  await newProject(page, "A project with a long name for a small screen");
  await addItem(page, { title: "Something to do today", date: await browserDate(page) });
  await page.getByRole("checkbox", { name: "Done: Something to do today" }).check();
  await page.setViewportSize({ width: 400, height: 844 });
  for (const theme of ["light", "dark"]) {
    await page.context().addCookies([{ name: "hq-theme", value: theme, url: "http://localhost:3100" }]);
    for (const path of ["/", "/inbox", "/projects", "/everything", "/everything?status=done"]) {
      await page.goto(path);
      if (path === "/") await page.getByText("Show as numbers").click();
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, `${theme} ${path}`).toBeLessThanOrEqual(400);
    }
  }
});

// Independent check of slices 32 to 35, findings 1 and 2: at computer widths the "Latest done"
// title was cut to about one letter, and its date was the UTC date.
test.describe("Projects details at computer width, in New York", () => {
  test.use({ timezoneId: "America/New_York", viewport: { width: 1280, height: 800 } });

  test("the latest done title has room and a tooltip, and its date is the person's own", async ({ page }) => {
    const email = await signInNewAccount(page, "views-details-wide");
    for (const name of ["Corner Bakery", "Second Shop", "Third Shop"]) await newProject(page, name);
    const owner = `(select id from auth.users where email = ${sqlText(email)})`;
    const title = "Test the cinnamon bun recipe with the new oven";
    // 9:44 pm on June 10 in New York is 01:44 on June 11 in UTC.
    localSql(`insert into public.items (account_id, project_id, title, done_at)
      values (${owner}, (select id from public.projects where account_id = ${owner} and name = 'Corner Bakery'), ${sqlText(title)}, '2026-06-11T01:44:00Z')`);

    for (const width of [1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/projects?details=1");
      const details = page.getByRole("group", { name: "Corner Bakery details" });
      await expect(details).toContainText("Jun 10, 2026");
      await expect(details).not.toContainText("Jun 11");
      const shown = details.getByText(title);
      await expect(shown).toHaveAttribute("title", title);
      const room = await shown.evaluate((el) => ({ width: el.getBoundingClientRect().width, cut: el.scrollWidth > el.clientWidth }));
      expect(room.cut ? room.width : 999, `title width at ${width}`).toBeGreaterThanOrEqual(150);
    }
  });

  // Recheck of slices 32 to 35: the "Updated" date on a project's page used the UTC day.
  test("a project's Updated date is the person's own day", async ({ page }) => {
    const email = await signInNewAccount(page, "views-updated-zone");
    const owner = `(select id from auth.users where email = ${sqlText(email)})`;
    // 9:44 pm on June 10 in New York is 01:44 on June 11 in UTC. Added straight to the database,
    // because the app always stamps a change with the current time.
    localSql(`insert into public.projects (account_id, name, updated_at) values (${owner}, 'Night Owl Press', '2026-06-11T01:44:00Z')`);
    await page.goto("/projects");
    await page.getByRole("region", { name: "Projects" }).getByRole("link", { name: /^Night Owl Press:/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Night Owl Press" })).toBeVisible();
    await expect(page.getByText("Updated Jun 10, 2026")).toBeVisible();
  });
});
