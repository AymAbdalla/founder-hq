import { expect, test, type Locator, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// The board at /board (plan slices 27 and 44, spec P55). Four columns: Waiting and Ready are the
// To do cards, sorted from their links. Cards move four independent ways (Move to buttons, arrow
// keys, mouse drag, the State field), announced in words and saved through the server. A side
// panel, filters, a short Done and one column at a time on a phone. VoiceOver is a manual run.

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

// A card's title opens the side panel; the panel's Open task link goes to the task's own page.
async function openTask(page: Page, title: string) {
  await page.getByRole("link", { name: title, exact: true }).click();
  await page.getByRole("complementary", { name: `Task details: ${title}` }).getByRole("link", { name: "Open task" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

function seedWait(email: string, waiter: string, blocker: string) {
  const id = (title: string) => `(select id from public.items where account_id = ${owner(email)} and title = ${sqlText(title)})`;
  localSql(`insert into public.item_waits (account_id, item_id, waits_on_id) values (${owner(email)}, ${id(waiter)}, ${id(blocker)})`);
}

async function openBoard(page: Page, path = "/board") {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
  await settle(page);
}

test("shows Waiting, Ready, Doing and Done with counts; old Done and archived projects stay out", async ({ page }) => {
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
  await expect(headings).toHaveText([/^Waiting\s*0$/, /^Ready\s*2$/, /^Doing\s*1$/, /^Done · last 7 days\s*1$/]);
  await expect(column(page, "Ready").getByRole("list", { name: "Ready cards" }).getByRole("listitem")).toHaveCount(2);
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
  await expect(column(page, "Done")).toContainText("Nothing finished in the last 7 days");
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
  await expect(column(page, "Ready").getByRole("listitem")).toHaveCount(0);
  // The card moves on screen at once and is saved a moment later. Wait for the save, then
  // reload: a reload in the same instant can still show the old column (plan, open questions).
  await expect.poll(() => sqlRows(`select state from public.items where account_id = ${owner(email)}`)).toEqual([{ state: "doing" }]);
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

  await openTask(page, "Send the invoices");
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
  await openTask(page, "Plan the week");
  const form = page.getByRole("form", { name: "Edit item" });
  await expect(form.getByLabel("State")).toHaveValue("todo");
  await form.getByLabel("State").selectOption({ label: "Doing" });
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByRole("status")).toHaveText("Saved.");
  await openBoard(page);
  await expect(card(column(page, "Doing"), "Plan the week")).toBeVisible();

  // Tick it elsewhere, then save a note from a form opened before: the tick stays.
  await openTask(page, "Plan the week");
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
  await expect(card(column(page, "Ready"), "Write the launch post")).toBeFocused();
  await expect.poll(() => sqlRows(`select state from public.items where title = 'Write the launch post' and account_id = ${owner(email)}`)[0]).toEqual({ state: "todo" });
  await page.reload();
  await expect(card(column(page, "Ready"), "Write the launch post")).toBeVisible();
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
  const source = card(column(page, "Ready"), "Write the launch post");
  const target = column(page, "Doing");
  await source.hover();
  await page.mouse.down();
  await target.hover();
  await target.hover({ position: { x: 40, y: 80 } });
  await expect(target).toHaveAttribute("data-over", "true");
  await expect(target.getByText("Drop here to move to Doing")).toBeVisible();
  await page.mouse.up();
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
  await expect(card(column(page, "Ready"), "Stay put")).toBeVisible();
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
  await expect(alert).toContainText("back in Ready");
  await expect(card(column(page, "Ready"), "Write the launch post")).toBeVisible();
  await expect(column(page, "Doing").getByRole("listitem")).toHaveCount(0);
  await context.setOffline(false);
  await page.reload();
  await expect(card(column(page, "Ready"), "Write the launch post")).toBeVisible();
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
  await expect(page).toHaveURL(/\/board\?project=[0-9a-f-]{36}&priority=&q=$/);
  await expect(page.getByRole("link", { name: "Beta task", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Alpha task", exact: true })).toHaveCount(0);
  await expect(filter.getByLabel("Project")).toHaveValue(/[0-9a-f-]{36}/);

  await filter.getByLabel("Project").selectOption({ label: "Inbox" });
  await filter.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/project=inbox&priority=&q=$/);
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

test("on a phone one column shows at a time, picked from four buttons with counts, at 390px and 320px", async ({ page }) => {
  const email = await signInNewAccount(page, "board-phone");
  seedProjects(email, ["A project with a long name for a small screen"]);
  seedItems(email, [
    { title: "A".repeat(120), project: "A project with a long name for a small screen", kind: "reminder", date: "2027-01-02", priority: "high" },
    { title: "Doing this now", state: "doing" },
    { title: "Already finished", state: "done", daysAgoDone: 1 },
  ]);
  const tabs = page.getByRole("group", { name: "Column to show" });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await openBoard(page);
    const [scroll, inner] = await boardWidth(page);
    expect(scroll, `${width}px scrolls sideways`).toBeLessThanOrEqual(inner);
    await expect(tabs.getByRole("button")).toHaveText([/^Waiting\s*0$/, /^Ready\s*1$/, /^Doing\s*1$/, /^Done\s*1$/]);
    // Ready shows first, alone.
    await expect(tabs.getByRole("button", { name: /Ready/ })).toHaveAttribute("aria-pressed", "true");
    await expect(column(page, "Ready")).toBeVisible();
    for (const name of ["Waiting", "Doing", "Done"]) await expect(column(page, name)).toBeHidden();
    await tabs.getByRole("button", { name: /Doing/ }).click();
    await expect(column(page, "Doing")).toBeVisible();
    await expect(column(page, "Ready")).toBeHidden();
    // Targets are about 44px.
    for (const box of [await moveButton(page, "Doing this now", "Done").boundingBox(), await tabs.getByRole("button", { name: /Done/ }).boundingBox()]) {
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
  }
  // Check 113, phone part: at 400 pixels wide one column shows, and a moved card takes the view with it.
  await page.setViewportSize({ width: 400, height: 844 });
  await openBoard(page);
  await tabs.getByRole("button", { name: /Doing/ }).click();
  await moveButton(page, "Doing this now", "Done").click();
  await expect(card(column(page, "Done"), "Doing this now")).toBeVisible();
  await expect(tabs.getByRole("button")).toHaveText([/^Waiting\s*0$/, /^Ready\s*1$/, /^Doing\s*0$/, /^Done\s*2$/]);
  // The side panel opens as a sheet that fits the screen.
  await page.getByRole("link", { name: "Already finished", exact: true }).click();
  await expect(page.getByRole("complementary", { name: "Task details: Already finished" })).toBeVisible();
  const [scroll, inner] = await boardWidth(page);
  expect(scroll).toBeLessThanOrEqual(inner);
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
    const colBg = await column(page, "Ready").evaluate((el) => getComputedStyle(el).backgroundColor);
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

test("a card waits until what it waits on is done, and starting it early warns (check 112)", async ({ page }) => {
  const email = await signInNewAccount(page, "board-waiting");
  seedItems(email, [{ title: "Sew the kite" }, { title: "Order the fabric" }, { title: "Paint the box" }, { title: "Buy the paint" }]);
  seedWait(email, "Sew the kite", "Order the fabric");
  seedWait(email, "Paint the box", "Buy the paint");
  await openBoard(page);

  await expect(card(column(page, "Waiting"), "Sew the kite")).toContainText("Waiting on 1");
  await expect(card(column(page, "Ready"), "Order the fabric")).toContainText("Holding up 1");
  await expect(column(page, "Waiting").getByRole("heading")).toContainText("2");

  // Tick Y: X is under Ready with no other action, and stays there after a reload.
  await moveButton(page, "Order the fabric", "Done").click();
  await expect(card(column(page, "Ready"), "Sew the kite")).toBeVisible();
  await expect(card(column(page, "Ready"), "Sew the kite")).not.toContainText("Waiting on");
  // Wait for the save before reloading (see the Move to buttons test).
  await expect.poll(() => sqlRows(`select state from public.items where title = 'Order the fabric' and account_id = ${owner(email)}`)).toEqual([{ state: "done" }]);
  await page.reload();
  await expect(card(column(page, "Ready"), "Sew the kite")).toBeVisible();

  // Start a card while it still waits: allowed, with a warning that says on how many.
  await moveButton(page, "Paint the box", "Doing").click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Moved “Paint the box” to Doing. It still waits on 1 task.");
  await expect(card(column(page, "Doing"), "Paint the box")).toContainText("Waiting on 1");
  await expect.poll(() => sqlRows(`select state from public.items where title = 'Paint the box' and account_id = ${owner(email)}`)[0]).toEqual({ state: "doing" });

  // Back to To do, it lands where its links put it: under Waiting.
  await moveButton(page, "Paint the box", "To do").click();
  await expect(card(column(page, "Waiting"), "Paint the box")).toBeVisible();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Moved “Paint the box” to Waiting. It waits on 1 task.");
});

test("a long column scrolls by itself while its name and the other columns stay put; Done stays short (check 113)", async ({ page }) => {
  // Forty rows are seeded one statement at a time, which is slow beside other tests.
  test.setTimeout(90_000);
  const email = await signInNewAccount(page, "board-scroll");
  seedItems(email, [
    ...Array.from({ length: 30 }, (_, i) => ({ title: `Ready card ${String(i + 1).padStart(2, "0")}` })),
    { title: "In hand", state: "doing" as const },
    ...Array.from({ length: 8 }, (_, i) => ({ title: `Finished ${i + 1}`, state: "done" as const, daysAgoDone: i % 6 })),
    { title: "Finished long ago A", state: "done" as const, daysAgoDone: 9 },
    { title: "Finished long ago B", state: "done" as const, daysAgoDone: 12 },
  ]);
  await openBoard(page);

  const ready = column(page, "Ready");
  const tops = async () => [
    (await ready.getByRole("heading").boundingBox())!.y,
    (await column(page, "Doing").getByRole("heading").boundingBox())!.y,
    (await card(column(page, "Doing"), "In hand").boundingBox())!.y,
  ];
  const before = await tops();
  const scroller = ready.locator(".board-scroll");
  expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(card(ready, "Ready card 30")).toBeInViewport();
  expect(await tops()).toEqual(before);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(ready.getByRole("heading")).toContainText("30");

  // Done: the last 7 days count, six cards show, and the rest are one click away.
  const done = column(page, "Done");
  await expect(done.getByRole("heading")).toHaveText(/^Done · last 7 days\s*8$/);
  await expect(done.getByRole("list", { name: "Done cards" }).getByRole("listitem")).toHaveCount(6);
  await expect(done.getByText("Finished long ago A")).toBeHidden();
  await done.getByText("Show 4 older").click();
  await expect(done.getByRole("list", { name: "Older Done cards" }).getByRole("listitem")).toHaveCount(4);
  await expect(done.getByText("Finished long ago B")).toBeVisible();
});

test("choosing a card opens the side panel; filters change the counts and the bar (check 114)", async ({ page }) => {
  const email = await signInNewAccount(page, "board-panel");
  seedProjects(email, ["Alpha Launch", "Beta Garden"]);
  seedItems(email, [
    { title: "Write the post", project: "Alpha Launch", priority: "high", date: "2027-01-15" },
    { title: "Pick the photos", project: "Alpha Launch" },
    { title: "Send the post", project: "Alpha Launch" },
    { title: "Dig the beds", project: "Beta Garden", state: "doing", priority: "high" },
    { title: "Plant the beans", project: "Beta Garden", state: "done", daysAgoDone: 1 },
  ]);
  seedWait(email, "Write the post", "Pick the photos");
  seedWait(email, "Send the post", "Write the post");
  await openBoard(page);

  const words = page.getByRole("group", { name: "Progress" });
  await expect(words).toContainText("1 done this week");
  await expect(words).toContainText("1 doing");
  await expect(words).toContainText("1 ready");
  await expect(words).toContainText("2 waiting");

  await page.getByRole("link", { name: "Write the post", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Task details: Write the post" });
  await expect(panel).toBeFocused();
  await expect(panel).toContainText("Waiting");
  await expect(panel).toContainText("Alpha Launch");
  await expect(panel).toContainText("High priority");
  await expect(panel).toContainText("Jan 15, 2027");
  await expect(panel.getByText("Still waiting on 1 task below. You can start it anyway.")).toBeVisible();
  await expect(panel.getByRole("region", { name: /^Waiting on/ }).getByRole("link", { name: "Pick the photos" })).toBeVisible();
  await expect(panel.getByRole("region", { name: /^Holding up/ }).getByRole("link", { name: "Send the post" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Open task" })).toHaveAttribute("href", /\/items\/[0-9a-f-]{36}$/);

  // Start anyway from the panel: the card moves, the panel stays and says so.
  await panel.getByRole("button", { name: "Start anyway" }).click();
  await expect(card(column(page, "Doing"), "Write the post")).toBeVisible();
  await expect(panel.getByText("Started, but still waiting on 1 task below.")).toBeVisible();
  // Escape closes it and focus goes back to the card's title.
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Write the post", exact: true })).toBeFocused();

  // Filter by project: the counts and the bar's words follow.
  const filter = page.getByRole("form", { name: "Filter the board" });
  await filter.getByLabel("Project").selectOption({ label: "Beta Garden" });
  await filter.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/project=[0-9a-f-]{36}/);
  await expect(words).toContainText("1 done this week");
  await expect(words).toContainText("1 doing");
  await expect(words).toContainText("0 ready");
  await expect(words).toContainText("0 waiting");
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText([/^Waiting\s*0$/, /^Ready\s*0$/, /^Doing\s*1$/, /^Done · last 7 days\s*1$/]);

  // Priority and search narrow it too, and an empty result says so.
  await page.goto("/board?priority=high");
  await expect(page.getByRole("link", { name: "Dig the beds", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Write the post", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pick the photos", exact: true })).toHaveCount(0);
  await filter.getByLabel("Search titles").fill("BEDS");
  await filter.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("link", { name: "Dig the beds", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Write the post", exact: true })).toHaveCount(0);
  await page.goto("/board?q=zebra");
  await expect(page.getByText("Nothing matches these filters.")).toBeVisible();
});

// Fixes after the first independent check of slices 42 to 48.
test("a move says Saving until the server has it, then stops saying it", async ({ page }) => {
  const email = await signInNewAccount(page, "board-saving");
  seedItems(email, [{ title: "Write the launch post" }]);
  await openBoard(page);
  await expect(page.getByText("Saving", { exact: true })).toHaveCount(0);
  // Hold the save back for a moment, as a slow connection would.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/board*", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  await moveButton(page, "Write the launch post", "Doing").click();
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
  await expect(page.getByText("Saving", { exact: true })).toBeVisible();
  expect(sqlRows(`select state from public.items where account_id = ${owner(email)}`)).toEqual([{ state: "todo" }]);
  release();
  await expect(page.getByText("Saving", { exact: true })).toHaveCount(0);
  expect(sqlRows(`select state from public.items where account_id = ${owner(email)}`)).toEqual([{ state: "doing" }]);
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
});

test("a board left open shows a change made elsewhere when its tab is returned to (spec P56)", async ({ page }) => {
  const email = await signInNewAccount(page, "board-return");
  seedItems(email, [{ title: "Write the launch post" }]);
  await openBoard(page);
  await expect(card(column(page, "Ready"), "Write the launch post")).toBeVisible();
  // The change is made somewhere else (another tab, the calendar, an agent).
  localSql(`update public.items set state = 'doing' where account_id = ${owner(email)}`);
  // Coming back to the tab is a visibilitychange while the page is visible.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
  await expect(column(page, "Ready").getByRole("listitem")).toHaveCount(0);
});

// Fix after the recheck: Back, and a remembered page, must not show the board as it was.
test("going back to the board, by the Back button or by its menu link, shows a change made elsewhere", async ({ page }) => {
  const email = await signInNewAccount(page, "board-back");
  seedItems(email, [{ title: "Write the launch post" }, { title: "Book the venue" }]);
  await openBoard(page);
  await openTask(page, "Write the launch post");
  // Changed somewhere else while the task's page is open.
  localSql(`update public.items set state = 'doing' where account_id = ${owner(email)} and title = 'Write the launch post'`);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
  await expect(card(column(page, "Doing"), "Write the launch post")).toBeVisible();
  await expect(card(column(page, "Ready"), "Write the launch post")).toHaveCount(0);

  // The same through a link, inside the 30 seconds a page is remembered for.
  await page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  localSql(`update public.items set state = 'done', done_at = now() where account_id = ${owner(email)} and title = 'Book the venue'`);
  await page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Board", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
  await expect(card(column(page, "Done"), "Book the venue")).toBeVisible();
  await expect(card(column(page, "Ready"), "Book the venue")).toHaveCount(0);
});
