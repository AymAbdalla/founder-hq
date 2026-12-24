import { expect, test, type Page } from "@playwright/test";
import { localSql, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Achievements: 112 badges worked out from the account's own tasks, projects and Daily ticks.
// Nothing is stored, so these checks seed ordinary items and read the page. Invented data only.

async function watchPolicyViolations(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = seen;
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);

const owner = (email: string) => `(select id from auth.users where email = ${sqlText(email)})`;
const badge = (page: Page, title: string) => page.locator(".badge").filter({ has: page.getByText(title, { exact: true }) });

// Five finished tasks spread over five days in a row, ending yesterday; one is high priority.
function seedDone(email: string) {
  localSql(
    `insert into public.items (account_id, title, kind, priority, state, done_at, created_at) values ` +
      [1, 2, 3, 4, 5]
        .map((n) => `(${owner(email)}, ${sqlText(`Water the herb boxes ${n}`)}, 'todo', ${n === 1 ? "'high'" : "null"}, 'done', now() - interval '${n} days', now() - interval '10 days')`)
        .join(", "),
  );
}

test("a new account has every badge locked, in words", async ({ page }) => {
  await signInNewAccount(page, "ach-empty");
  await page.goto("/achievements");
  await expect(page.getByRole("heading", { level: 1, name: "Achievements" })).toBeVisible();
  await expect(page.locator(".page-head .when")).toHaveText("0 of 112 earned");
  await expect(page.locator(".badge")).toHaveCount(112);
  await expect(page.locator('.badge[data-earned="true"]')).toHaveCount(0);
  await expect(page.locator(".badge svg")).toHaveCount(112);
  // Each of the 14 groups shows progress on its first badge; the rest say Locked.
  await expect(page.locator(".badge progress")).toHaveCount(14);
  await expect(page.locator(".badge-locked")).toHaveCount(98);
  await expect(badge(page, "First seed")).toContainText("0 of 1");
});

test("finished tasks earn badges with the day they were earned, and only for their own account", async ({ page, browser }) => {
  const email = await signInNewAccount(page, "ach-earned");
  seedDone(email);
  await page.goto("/achievements");
  await expect(badge(page, "First seed")).toContainText(/Earned [A-Z][a-z]{2} \d{1,2}, \d{4}/);
  await expect(badge(page, "First seed")).toHaveAttribute("data-earned", "true");
  await expect(badge(page, "Sprout")).toContainText("Earned"); // 5 tasks
  await expect(badge(page, "Potted seedling")).toContainText("5 of 10");
  await expect(badge(page, "Lantern")).toContainText("Earned"); // 5 days in a row
  await expect(badge(page, "Boots on")).toContainText("Earned"); // 1 high-priority task
  await expect(badge(page, "Compass")).toContainText("1 of 3");
  await expect(badge(page, "Orchard")).toContainText("Locked");
  await expect(page.locator(".page-head .when")).not.toHaveText("0 of 112 earned");

  // Someone else's finished tasks never count.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signInNewAccount(otherPage, "ach-other");
  await otherPage.goto("/achievements");
  await expect(otherPage.locator(".page-head .when")).toHaveText("0 of 112 earned");
  await other.close();
});

test("Today has an Achievements card that opens the page, and the side menu links to it", async ({ page }) => {
  const email = await signInNewAccount(page, "ach-card");
  seedDone(email);
  await page.goto("/");
  const card = page.getByRole("link", { name: /^Achievements/ }).filter({ hasText: "of 112 earned" });
  await expect(card).toContainText("Next:");
  await card.click();
  await expect(page).toHaveURL(/\/achievements$/);
  await expect(page.getByRole("heading", { level: 1, name: "Achievements" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Achievements" })).toHaveAttribute("aria-current", "page");
});

test("phone: the page fits the screen without sideways scrolling, in light and dark", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInNewAccount(page, "ach-phone");
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/achievements");
    await expect(page.locator(".badge")).toHaveCount(112);
    const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(sizes[0], `no sideways scroll in ${scheme}`).toBeLessThanOrEqual(sizes[1]);
  }
  // On a phone the Today tab stays marked while Achievements is open.
  await expect(page.getByRole("navigation", { name: "Main" }).locator('[aria-current="page"]')).toHaveText("Today");
});

// The page is long enough to arrive in pieces. A piece that began inside a picture used to be
// wrapped in a holder with an inline style, which the content policy refuses; the pictures are
// drawn whole now. Checked on several fresh loads, since it depended on where the pieces split.
test("no content-policy violations, with nothing earned and with badges earned", async ({ page }) => {
  const email = await signInNewAccount(page, "ach-policy");
  for (let load = 0; load < 4; load++) {
    if (load === 2) seedDone(email);
    await watchPolicyViolations(page);
    await page.goto("/achievements");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".badge")).toHaveCount(112);
    expect(await violations(page), `load ${load}`).toEqual([]);
  }
});
