import { expect, test, type Locator, type Page } from "@playwright/test";
import { localSql, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slice 48 (spec P75, check 119): the Stats page. With a seeded account each of the five
// stats shows the expected number, and the numbers in words agree with the chart.

const owner = (email: string) => `(select id from auth.users where email = ${sqlText(email)})`;
const project = (email: string, name: string) => `(select id from public.projects where account_id = ${owner(email)} and name = ${sqlText(name)})`;
const itemId = (email: string, title: string) => `(select id from public.items where account_id = ${owner(email)} and title = ${sqlText(title)})`;

type Seed = { title: string; project?: string; state?: "todo" | "doing" | "done"; doneDaysAgo?: number; addedDaysAgo?: number; doingDaysAgo?: number };
function seed(email: string, rows: Seed[]) {
  for (const r of rows) {
    const state = r.state ?? (r.doneDaysAgo !== undefined ? "done" : "todo");
    const ago = (n: number | undefined) => (n === undefined ? "null" : `now() - interval '${n} days'`);
    localSql(`insert into public.items (account_id, project_id, title, state, done_at, created_at, doing_since)
      values (${owner(email)}, ${r.project ? project(email, r.project) : "null"}, ${sqlText(r.title)}, '${state}', ${ago(r.doneDaysAgo)}, ${ago(r.addedDaysAgo ?? 100)}, ${ago(r.doingDaysAgo)})`);
  }
}
const waits = (email: string, item: string, on: string) =>
  localSql(`insert into public.item_waits (account_id, item_id, waits_on_id) values (${owner(email)}, ${itemId(email, item)}, ${itemId(email, on)})`);

const stat = (page: Page, name: string | RegExp): Locator => page.getByRole("region", { name });
// What a stat's rows say in words, and what its bars are drawn from.
const rowsOf = (scope: Locator) => scope.locator(".stat-rows li");
const barValues = async (scope: Locator) => (await scope.locator(".stat-fill").evaluateAll((els) => els.map((el) => Number(el.getAttribute("data-value")))));
const barWidths = async (scope: Locator) => (await scope.locator(".stat-fill").evaluateAll((els) => els.map((el) => Number(el.getAttribute("width")))));

async function seeded(page: Page, label: string) {
  const email = await signInNewAccount(page, label);
  for (const name of ["Kite Shop", "Crumb & Co."]) localSql(`insert into public.projects (account_id, name, status) values (${owner(email)}, ${sqlText(name)}, 'active')`);
  seed(email, [
    // Done: Kite Shop 3 in the last 7 days and 1 more in the last 30; Crumb & Co. 1, 20 days ago.
    { title: "Kite done 1", project: "Kite Shop", doneDaysAgo: 1 },
    { title: "Kite done 2", project: "Kite Shop", doneDaysAgo: 2 },
    { title: "Kite done 3", project: "Kite Shop", doneDaysAgo: 3 },
    { title: "Kite done 4", project: "Kite Shop", doneDaysAgo: 15 },
    { title: "Crumb done 1", project: "Crumb & Co.", doneDaysAgo: 20 },
    // Open, with a chain: Order holds up Sew, which holds up Photograph.
    { title: "Order the fabric", project: "Kite Shop" },
    { title: "Sew the kite", project: "Kite Shop" },
    { title: "Photograph the kite", project: "Kite Shop" },
    { title: "Bake test loaves", project: "Crumb & Co." },
    // In Doing: 9 days, 5 days and 2 days.
    { title: "Rewrite the menu", project: "Crumb & Co.", state: "doing", doingDaysAgo: 9 },
    { title: "Price the kites", project: "Kite Shop", state: "doing", doingDaysAgo: 5 },
    { title: "Sketch a logo", state: "doing", doingDaysAgo: 2 },
  ]);
  waits(email, "Sew the kite", "Order the fabric");
  waits(email, "Photograph the kite", "Sew the kite");
  return email;
}

test("each of the five stats shows the expected number, and its words agree with its chart (check 119)", async ({ page }) => {
  await seeded(page, "stats-a");
  await page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Stats" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Stats" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "30 days" })).toHaveAttribute("aria-current", "page");

  // 1. Where the work went, last 30 days.
  const went = stat(page, "Where the work went · last 30 days");
  await expect(went.locator(".stat-big")).toHaveText("Kite Shop got the most: 4 of 5 tasks done.");
  await expect(rowsOf(went).locator(".stat-name")).toHaveText(["Kite Shop", "Crumb & Co."]);
  await expect(rowsOf(went).locator(".stat-num")).toHaveText(["4 done", "1 done"]);
  expect(await barValues(went)).toEqual([4, 1]);
  expect(await barWidths(went)).toEqual([100, 25]);
  await expect(went.locator(".stat-do")).toHaveText("Is that the project you meant to push?");

  // 2. Going quiet: Crumb & Co. last finished something 20 days ago, Kite Shop yesterday.
  const quiet = stat(page, "Going quiet");
  await expect(quiet.locator(".stat-big")).toHaveText("Crumb & Co.: nothing done for 20 days.");
  await expect(rowsOf(quiet).locator(".stat-num")).toHaveText(["2 open · last done 20 days ago", "4 open · last done 1 day ago"]);
  expect(await barValues(quiet)).toEqual([20, 1]);

  // 3. Biggest blockers, counting the chain.
  const blockers = stat(page, "Biggest blockers");
  await expect(blockers.locator(".stat-big")).toHaveText("“Order the fabric” holds up 2 tasks.");
  await expect(rowsOf(blockers).getByRole("link")).toHaveText(["Order the fabric", "Sew the kite"]);
  await expect(rowsOf(blockers).locator(".stat-num")).toHaveText(["Frees 2", "Frees 1"]);
  await expect(rowsOf(blockers).locator(".stat-sub")).toHaveText(["Kite Shop · Ready", "Kite Shop · Waiting"]);
  expect(await barValues(blockers)).toEqual([2, 1]);

  // 4. Stuck in Doing.
  const stuck = stat(page, "Stuck in Doing");
  await expect(stuck.locator(".stat-big")).toHaveText("2 tasks have been in Doing for 5 days or more. 3 are in Doing at once.");
  await expect(rowsOf(stuck).getByRole("link")).toHaveText(["Rewrite the menu", "Price the kites", "Sketch a logo"]);
  await expect(rowsOf(stuck).locator(".stat-num")).toHaveText(["9 days · stuck", "5 days · stuck", "2 days"]);
  expect(await barValues(stuck)).toEqual([9, 5, 2]);

  // 5. Added and done, by week: the table says what the bars are drawn from, week by week.
  const weeks = stat(page, "Added and done, by week");
  await expect(weeks.getByRole("img", { name: /^Tasks added and done in each of the last 8 weeks\./ })).toBeVisible();
  await weeks.locator("summary", { hasText: "The same numbers as a table" }).click();
  const table = await weeks.locator("tbody tr").evaluateAll((rows) => rows.map((r) => ({ week: r.getAttribute("data-week"), added: Number(r.children[1].textContent), done: Number(r.children[2].textContent) })));
  const bars = await weeks.locator("svg.stat-weeks g").evaluateAll((groups) =>
    groups.map((g) => ({ week: g.querySelector(".stat-added")!.getAttribute("data-week"), added: Number(g.querySelector(".stat-added")!.getAttribute("data-value")), done: Number(g.querySelector(".stat-done")!.getAttribute("data-value")) })),
  );
  expect(table).toHaveLength(8);
  expect(bars).toEqual(table);
  // Five items were done in the last 20 days, so the eight weeks hold all five. Nothing was added.
  expect(table.reduce((sum, w) => sum + w.done, 0)).toBe(5);
  expect(table.reduce((sum, w) => sum + w.added, 0)).toBe(0);
  await expect(weeks.locator(".stat-big")).toContainText("Over 8 weeks: 0 added, 5 done.");

  // 7 days: only the first stat follows the period.
  await page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/\/stats\?days=7$/);
  const week = stat(page, "Where the work went · last 7 days");
  await expect(week.locator(".stat-big")).toHaveText("Kite Shop got the most: 3 of 3 tasks done.");
  expect(await barValues(week)).toEqual([3]);
  await expect(stat(page, "Stuck in Doing").locator(".stat-big")).toContainText("3 are in Doing at once.");

  // A blocker's row opens the task.
  await stat(page, "Biggest blockers").getByRole("link", { name: "Order the fabric" }).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
});

test("a new account sees each stat say there is nothing yet, and another account's items never count", async ({ page, browser }) => {
  const other = await browser.newContext();
  const pageA = await other.newPage();
  await seeded(pageA, "stats-owner");
  await other.close();

  await signInNewAccount(page, "stats-empty");
  await page.goto("/stats");
  await expect(stat(page, /^Where the work went/).locator(".stat-big")).toHaveText("Nothing was done in the last 30 days.");
  await expect(stat(page, "Going quiet").locator(".stat-big")).toHaveText("No active project has open tasks.");
  await expect(stat(page, "Biggest blockers").locator(".stat-big")).toHaveText("Nothing is holding anything up.");
  await expect(stat(page, "Stuck in Doing").locator(".stat-big")).toHaveText("Nothing is in Doing.");
  await expect(stat(page, "Added and done, by week").locator(".stat-big")).toHaveText("This week so far: 0 added, 0 done. Over 8 weeks: 0 added, 0 done.");
  await expect(page.getByRole("main")).not.toContainText("Kite Shop");
  await expect(page.locator(".stat-rows li")).toHaveCount(0);
});

test("on a phone Stats is reached from Today, the Today tab stays marked, and nothing scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seeded(page, "stats-phone");
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Stats", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Stats" })).toBeVisible();
  await expect(page.locator("nav.tabbar").locator('[aria-current="page"]')).toHaveText("Today");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // One stat per row on a phone.
  await expect(page.locator(".stat")).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const boxes = await page.locator(".stat").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
  expect(new Set(boxes).size).toBe(1);
});

// Fix after the first independent check of slices 42 to 48.
test("on a phone a long right-hand text in Going quiet leaves the project's name readable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = await signInNewAccount(page, "stats-squeeze");
  const name = "Weekend Hauling and Removals";
  localSql(`insert into public.projects (account_id, name, status) values (${owner(email)}, ${sqlText(name)}, 'active')`);
  // Never finished anything, so the row carries the longest text there is.
  seed(email, Array.from({ length: 12 }, (_, i) => ({ title: `Haul job ${i + 1}`, project: name, addedDaysAgo: 120 })));
  await page.goto("/stats");
  const row = rowsOf(stat(page, "Going quiet")).first();
  await expect(row.locator(".stat-num")).toHaveText("12 open · nothing done yet, first task 120 days ago");
  const box = (await row.locator(".stat-name").boundingBox())!;
  // The name gets at least 40% of the row, and wraps to no more than two lines of 19px.
  const rowWidth = (await row.boundingBox())!.width;
  expect(box.width).toBeGreaterThanOrEqual(rowWidth * 0.4);
  expect(box.height).toBeLessThanOrEqual(2 * 19 + 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
