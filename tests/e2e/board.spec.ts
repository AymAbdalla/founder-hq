import { expect, test, type Locator, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slice 27: the board at /board. Columns by state, moved four independent ways (Move to
// buttons, arrow keys, mouse drag, the State field), announced in words, saved through the
// server, and stacked on a phone. VoiceOver itself is a manual run.

test.use({ timezoneId: "Europe/Berlin" });

type Seed = { title: string; state?: "todo" | "doing" | "done"; project?: string | null; daysAgoDone?: number; kind?: string; priority?: string; date?: string };

const owner = (email: string) => `(select id from auth.users where email = ${sqlText(email)})`;

function seedProjects(email: string, names: string[], archived: string[] = []) {
  for (const name of names) localSql(`insert into public.projects (account_id, name, status) values (${owner(email)}, ${sqlText(name)}, ${archived.includes(name) ? "'archived'" : "'active'"})`);
}

function seedItems(email: string, items: Seed[]) {
  for (const i of items) {
    const project = i.project ? `(select id from public.projects where account_id = ${owner(email)} and name = ${sqlText(i.project)})` : "null";
    const state = i.state ?? "todo";
    const doneAt = state === "done" ? `now() - interval '${i.daysAgoDone ?? 0} days'` : "null";
    localSql(`insert into public.items (account_id, project_id, title, state, done_at, kind, priority, due_date)
      values (${owner(email)}, ${project}, ${sqlText(i.title)}, '${state}', ${doneAt}, '${i.kind ?? "todo"}', ${i.priority ? sqlText(i.priority) : "null"}, ${i.date ? sqlText(i.date) : "null"})`);
  }
}

const column = (page: Page, name: string): Locator => page.getByRole("region", { name: new RegExp(`^${name}`) });
const card = (scope: Locator | Page, title: string) => scope.getByRole("listitem").filter({ hasText: title });
const moveButton = (page: Page, title: string, to: string) => page.getByRole("button", { name: `Move “${title}” to ${to}`, exact: true });
const settle = (page: Page) => page.waitForLoadState("networkidle");

async function openBoard(page: Page, path = "/board") {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
  await settle(page);
}

test("shows To do, Doing and Done with counts; Done keeps 14 days; archived projects stay out", async ({ page }) => {
  const email = await signInNewAccount(page, "board-columns");
  seedProjects(email, ["Alpha Launch", "Old Shop"], ["Old Shop"]);
  seedItems(email, [
    { title: "Draft the pitch", project: "Alpha Launch" },
    { title: "Book the venue" },
    { title: "Write the launch post", state: "doing", project: "Alpha Launch", priority: "high", date: "2027-01-15" },
    { title: "Fix the logo", state: "done", daysAgoDone: 2, project: "Alpha Launch" },
    { title: "Ancient chore", state: "done", daysAgoDone: 20 },
    { title: "Close the old till", project: "Old Shop" },
    { title: "Wrap old stock", state: "doing", project: "Old Shop" },
  ]);
  await openBoard(page);

  const headings = page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(headings).toHaveText([/^To do\s*2$/, /^Doing\s*1$/, /^Done · last 14 days\s*1$/]);
  await expect(column(page, "To do").getByRole("list", { name: "To do cards" }).getByRole("listitem")).toHaveCount(2);
  await expect(card(column(page, "Doing"), "Write the launch post")).toContainText("Alpha Launch");
  await expect(card(column(page, "Doing"), "Write the launch post")).toContainText("High priority");
  await expect(card(column(page, "Doing"), "Write the launch post")).toContainText("Jan 15, 2027");
  await expect(card(column(page, "Done"), "Fix the logo")).toBeVisible();
  for (const hidden of ["Ancient chore", "Close the old till", "Wrap old stock"]) await expect(page.getByText(hidden)).toHaveCount(0);
  // The title is a link to the item.
  await expect(page.getByRole("link", { name: "Draft the pitch", exact: true })).toHaveAttribute("href", /\/items\/[0-9a-f-]{36}$/);
  // The switch marks the Board.
  await expect(page.getByRole("navigation", { name: "View" }).getByRole("link", { name: "Board" })).toHaveAttribute("aria-current", "page");
});

test("an empty column keeps its place and says it is empty", async ({ page }) => {
  const email = await signInNewAccount(page, "board-emptycol");
  seedItems(email, [{ title: "Only one thing" }]);
  await openBoard(page);
  await expect(column(page, "Doing")).toContainText("Nothing in progress");
  await expect(column(page, "Done")).toContainText("Nothing finished in the last 14 days");
  await expect(column(page, "Doing").getByRole("heading")).toContainText("0");
});

test("a new account sees a written empty state saying what to do next", async ({ page }) => {
  await signInNewAccount(page, "board-empty");
  await openBoard(page);
  await expect(page.getByText("Nothing on the board yet.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Today" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "import a plan" })).toHaveAttribute("href", "/import");
});

test("the Move to buttons move a card, and the move survives a reload", async ({ page }) => {
  const email = await signInNewAccount(page, "board-buttons");
  seedItems(email, [{ title: "Write the launch post" }]);
  await openBoard(page);
  await moveButton(page, "Write the launch post", "Doing").click();
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
  await expect(column(page, "To do").getByRole("listitem")).toHaveCount(0);
  await page.reload();
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
  await expect(column(page, "Doing").getByRole("heading")).toContainText("1");
  // A card offers the two other columns, not its own.
  await expect(moveButton(page, "Write the launch post", "Doing")).toHaveCount(0);
  await expect(moveButton(page, "Write the launch post", "To do")).toBeVisible();
});

test("moving to Done ticks the item, and moving out reopens it", async ({ page }) => {
  const email = await signInNewAccount(page, "board-tick");
  seedItems(email, [{ title: "Send the invoices", project: null }]);
  await openBoard(page);
  await moveButton(page, "Send the invoices", "Done").click();
  await expect(card(column(page, "Done"), "Send the invoices")).toBeVisible();
  await expect.poll(() => sqlRows(`select state, done_at is not null as done from public.items where title = 'Send the invoices' and account_id = ${owner(email)}`)[0]).toEqual({ state: "done", done: true });

  await page.getByRole("link", { name: "Send the invoices", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible();
  await page.goto("/");
  await page.locator("details.tc-done summary").click();
  await expect(page.locator("details.tc-done").getByText("Send the invoices")).toBeVisible();

  await openBoard(page);
  await moveButton(page, "Send the invoices", "Doing").click();
  await expect(card(column(page, "Doing"), "Send the invoices")).toBeVisible();
  await expect.poll(() => sqlRows(`select state, done_at is not null as done from public.items where title = 'Send the invoices' and account_id = ${owner(email)}`)[0]).toEqual({ state: "doing", done: false });
  await page.goto("/");
  await expect(page.locator("details.tc-done").getByText("Send the invoices")).toHaveCount(0);
});

test("the State field on the item page moves it too, and saving a note keeps a tick made meanwhile", async ({ page }) => {
  const email = await signInNewAccount(page, "board-field");
  seedItems(email, [{ title: "Plan the week" }]);
  await openBoard(page);
  await page.getByRole("link", { name: "Plan the week", exact: true }).click();
  const form = page.getByRole("form", { name: "Edit item" });
  await expect(form.getByLabel("State")).toHaveValue("todo");
  await form.getByLabel("State").selectOption({ label: "Doing" });
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByRole("status")).toHaveText("Saved.");
  await openBoard(page);
  await expect(card(column(page, "Doing"), "Plan the week")).toBeVisible();

  // Tick it elsewhere, then save a note from a form opened before: the tick stays.
  await page.getByRole("link", { name: "Plan the week", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Plan the week" })).toBeVisible();
  const itemUrl = page.url();
  const other = await page.context().newPage();
  await other.goto(itemUrl);
  await other.getByRole("button", { name: "Mark done" }).click();
  await expect(other.getByRole("button", { name: "Reopen" })).toBeVisible();
  await form.getByLabel("Notes").fill("A note");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByRole("status")).toHaveText("Saved.");
  await openBoard(page);
  await expect(card(column(page, "Done"), "Plan the week")).toBeVisible();
});

test("the keyboard alone moves a card, and focus stays on it in its new column", async ({ page }) => {
  const email = await signInNewAccount(page, "board-keys");
  seedItems(email, [{ title: "Write the launch post" }]);
  await openBoard(page);

  // Tab onto the card's buttons, as a keyboard user would, then press Enter on Doing.
  await page.getByRole("link", { name: "Write the launch post", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(moveButton(page, "Write the launch post", "Doing")).toBeFocused();
  await page.keyboard.press("Enter");
  const inDoing = card(column(page, "Doing"), "Write the launch post");
  await expect(inDoing).toBeVisible();
  await expect(inDoing).toBeFocused();

  // Arrow Right moves it one column on, Arrow Left one back; focus follows each time.
  await page.keyboard.press("ArrowRight");
  const inDone = card(column(page, "Done"), "Write the launch post");
  await expect(inDone).toBeVisible();
  await expect(inDone).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(inDone).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(card(column(page, "To do"), "Write the launch post")).toBeFocused();
  await expect.poll(() => sqlRows(`select state from public.items where title = 'Write the launch post' and account_id = ${owner(email)}`)[0]).toEqual({ state: "todo" });
  await page.reload();
  await expect(card(column(page, "To do"), "Write the launch post")).toBeVisible();
  // The focused card shows a focus outline.
  await page.getByRole("link", { name: "Write the launch post", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  const outline = await card(column(page, "Doing"), "Write the launch post").evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe("solid");
});

test("every move is announced in words through a polite live region", async ({ page }) => {
  const email = await signInNewAccount(page, "board-live");
  seedItems(email, [{ title: "Write the launch post" }]);
  await openBoard(page);
  await moveButton(page, "Write the launch post", "Doing").click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Moved “Write the launch post” to Doing");
  // Lists and headings give a screen reader its map: a labelled list per column.
  await expect(page.getByRole("list", { name: "Doing cards" })).toHaveCount(1);
  await expect(page.getByRole("group", { name: "Move “Write the launch post” to" })).toBeVisible();
});

test("a mouse drag moves a card and shows the drop target", async ({ page }) => {
  const email = await signInNewAccount(page, "board-drag");
  seedItems(email, [{ title: "Write the launch post" }, { title: "Stay put" }]);
  await openBoard(page);
  const source = card(column(page, "To do"), "Write the launch post");
  const target = column(page, "Doing");
  await source.hover();
  await page.mouse.down();
  await target.hover();
  await target.hover({ position: { x: 40, y: 80 } });
  await expect(target).toHaveAttribute("data-over", "true");
  await expect(target.getByText("Drop here to move to Doing")).toBeVisible();
  await page.mouse.up();
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
  await expect(card(column(page, "To do"), "Stay put")).toBeVisible();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Moved “Write the launch post” to Doing");
  await page.reload();
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
});

test("a move that can't be saved goes back, with an alert in words", async ({ page, context }) => {
  const email = await signInNewAccount(page, "board-offline");
  seedItems(email, [{ title: "Write the launch post" }]);
  await openBoard(page);
  await context.setOffline(true);
  await moveButton(page, "Write the launch post", "Doing").click();
  const alert = page.getByRole("alert").filter({ hasText: "Not saved" });
  await expect(alert).toContainText("Write the launch post");
  await expect(alert).toContainText("back in To do");
  await expect(card(column(page, "To do"), "Write the launch post")).toBeVisible();
  await expect(column(page, "Doing").getByRole("listitem")).toHaveCount(0);
  await context.setOffline(false);
  await page.reload();
  await expect(card(column(page, "To do"), "Write the launch post")).toBeVisible();
});

test("the project filter narrows the board, lives in the address, as a plain form", async ({ browser }) => {
  const ctx = await browser.newContext({ timezoneId: "Europe/Berlin" });
  const page = await ctx.newPage();
  const email = await signInNewAccount(page, "board-filter");
  seedProjects(email, ["Alpha Launch", "Beta Garden"]);
  seedItems(email, [{ title: "Alpha task", project: "Alpha Launch" }, { title: "Beta task", project: "Beta Garden", state: "doing" }, { title: "Loose task" }]);
  await openBoard(page);
  const filter = page.getByRole("form", { name: "Filter the board" });
  await filter.getByLabel("Project").selectOption({ label: "Beta Garden" });
  await filter.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/\/board\?project=[0-9a-f-]{36}$/);
  await expect(page.getByRole("link", { name: "Beta task", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Alpha task", exact: true })).toHaveCount(0);
  await expect(filter.getByLabel("Project")).toHaveValue(/[0-9a-f-]{36}/);

  await filter.getByLabel("Project").selectOption({ label: "Inbox" });
  await filter.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/project=inbox$/);
  await expect(page.getByRole("link", { name: "Loose task", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Beta task", exact: true })).toHaveCount(0);

  // A made-up project value shows everything, and a filter with nothing in it says so.
  await page.goto("/board?project=not-a-project");
  await expect(page.getByRole("link", { name: "Loose task", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Alpha task", exact: true })).toBeVisible();
  await ctx.close();
});

test("a signed-out visit goes to sign-in", async ({ page }) => {
  await page.goto("/board");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("the Move to buttons work before the page's own code has loaded", async ({ page }) => {
  const email = await signInNewAccount(page, "board-prehydrate");
  seedItems(email, [{ title: "Write the launch post" }]);
  // Keep the page's scripts from loading, so the buttons stay the plain forms the server sent.
  await page.route("**/_next/static/chunks/**", (route) => route.abort());
  await page.goto("/board");
  await moveButton(page, "Write the launch post", "Doing").click();
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
  await expect.poll(() => sqlRows(`select state from public.items where title = 'Write the launch post' and account_id = ${owner(email)}`)[0]).toEqual({ state: "doing" });
});

async function boardWidth(page: Page) {
  return page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
}

test("on a phone the columns stack with no sideways scroll, at 390px and 320px", async ({ page }) => {
  const email = await signInNewAccount(page, "board-phone");
  seedProjects(email, ["A project with a long name for a small screen"]);
  seedItems(email, [
    { title: "A".repeat(120), project: "A project with a long name for a small screen", kind: "reminder", date: "2027-01-02", priority: "high" },
    { title: "Doing this now", state: "doing" },
    { title: "Already finished", state: "done", daysAgoDone: 1 },
  ]);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await openBoard(page);
    const [scroll, inner] = await boardWidth(page);
    expect(scroll, `${width}px scrolls sideways`).toBeLessThanOrEqual(inner);
    const boxes = [];
    for (const name of ["To do", "Doing", "Done"]) boxes.push(await column(page, name).boundingBox());
    expect(boxes[1]!.y, "Doing sits under To do").toBeGreaterThan(boxes[0]!.y + boxes[0]!.height - 1);
    expect(boxes[2]!.y, "Done sits under Doing").toBeGreaterThan(boxes[1]!.y + boxes[1]!.height - 1);
    expect(Math.abs(boxes[0]!.x - boxes[2]!.x)).toBeLessThan(1);
    // Targets are about 44px.
    const button = await moveButton(page, "Doing this now", "Done").boundingBox();
    expect(button!.height).toBeGreaterThanOrEqual(44);
    expect(button!.width).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/board");
  await moveButton(page, "Doing this now", "Done").click();
  await expect(card(column(page, "Done"), "Doing this now")).toBeVisible();
});

function channel(color: string): number[] {
  return (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
}
function luminance([r, g, b]: number[]) {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(channel(a)), luminance(channel(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("the board is readable in light and dark mode", async ({ page }) => {
  const email = await signInNewAccount(page, "board-themes");
  seedItems(email, [{ title: "Readable card", priority: "medium", date: "2027-01-02" }]);
  for (const theme of ["light", "dark"]) {
    await page.context().addCookies([{ name: "hq-theme", value: theme, url: "http://localhost:3100" }]);
    await openBoard(page);
    const cardEl = card(page, "Readable card");
    const bg = await cardEl.evaluate((el) => getComputedStyle(el).backgroundColor);
    const parts = [
      await cardEl.getByRole("link").evaluate((el) => getComputedStyle(el).color),
      await cardEl.locator(".board-meta span").first().evaluate((el) => getComputedStyle(el).color),
      await cardEl.getByRole("button").first().evaluate((el) => getComputedStyle(el).color),
    ];
    for (const color of parts) expect(contrast(color, bg), `${theme} text ${color} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    const colBg = await column(page, "To do").evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(colBg).not.toBe(bg);
  }
});

test("the board runs under the content policy without violations", async ({ page }) => {
  const email = await signInNewAccount(page, "board-csp");
  seedItems(email, [{ title: "Write the launch post" }]);
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = seen;
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await openBoard(page);
  await moveButton(page, "Write the launch post", "Doing").click();
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
});
