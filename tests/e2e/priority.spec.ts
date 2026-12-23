import { expect, test, type Locator, type Page } from "@playwright/test";
import { signInNewAccount } from "../support/session";

// Item priority (spec P51, P52; checks 64 to 67). Plan: docs/plans/item-priority-and-speed.md.

const addBox = (page: Page) => page.getByRole("form", { name: "Add an item" });
const group = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const row = (scope: Locator, title: string) => scope.getByRole("listitem").filter({ hasText: title });
const rowPriority = (page: Page, title: string) => page.getByRole("combobox", { name: `Priority: ${title}` });

type NewItem = { title: string; priority?: string; date?: string; project?: string };

async function addItem(page: Page, item: NewItem) {
  const box = addBox(page);
  await box.getByLabel("New item").fill(item.title);
  if (item.priority) await box.getByLabel("Priority").selectOption({ label: item.priority });
  if (item.project) await box.getByLabel("Project").selectOption({ label: item.project });
  if (item.date) await box.getByLabel("Date").fill(item.date);
  await box.getByRole("button", { name: "Add" }).click();
  await expect(box.getByRole("status")).toContainText(`Added “${item.title}”`);
}

// The word a sighted person reads on the row, separate from the control's own value.
const shownPriority = (page: Page, title: string) => row(group(page, "To sort"), title).locator(".prio-chip");

// Waits for the save to reach the server, not just for the control to change.
async function setRowPriority(page: Page, title: string, label: string) {
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  await rowPriority(page, title).selectOption({ label });
  await saved;
}

test("priority can be set while adding, on the edit page and from a list, and set back to none (check 64)", async ({ page }) => {
  await signInNewAccount(page, "priority-set");
  await page.goto("/inbox");
  await addItem(page, { title: "Quote the big job", priority: "High" });
  await addItem(page, { title: "Order new straps" });
  await addItem(page, { title: "Tidy the garage" });

  // Set on the edit page.
  await row(group(page, "To sort"), "Order new straps").getByRole("link", { name: "Order new straps" }).click();
  const form = page.getByRole("form", { name: "Edit item" });
  await expect(form.getByLabel("Priority")).toHaveValue("");
  await form.getByLabel("Priority").selectOption({ label: "Medium" });
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByRole("status")).toHaveText("Saved.");
  await expect(page.locator(".facts")).toContainText("Medium priority");

  // Set straight from the list.
  await page.goto("/inbox");
  await setRowPriority(page, "Tidy the garage", "Low");

  await page.reload();
  await expect(shownPriority(page, "Quote the big job")).toHaveText("High");
  await expect(shownPriority(page, "Order new straps")).toHaveText("Medium");
  await expect(shownPriority(page, "Tidy the garage")).toHaveText("Low");
  await expect(rowPriority(page, "Quote the big job")).toHaveValue("high");

  await setRowPriority(page, "Quote the big job", "No priority");
  await page.reload();
  await expect(rowPriority(page, "Quote the big job")).toHaveValue("");
  await expect(shownPriority(page, "Quote the big job")).not.toHaveText("High");
});

test("the add box goes back to no priority after an add", async ({ page }) => {
  await signInNewAccount(page, "priority-reset");
  await page.goto("/inbox");
  await addItem(page, { title: "First", priority: "High" });
  await expect(addBox(page).getByLabel("Priority")).toHaveValue("");
});

test("a priority that can't be saved goes back and says so", async ({ page, context }) => {
  await signInNewAccount(page, "priority-offline");
  await page.goto("/inbox");
  await addItem(page, { title: "Patch the tarp", priority: "Low" });
  await context.setOffline(true);
  await rowPriority(page, "Patch the tarp").selectOption({ label: "High" });
  await expect(row(group(page, "To sort"), "Patch the tarp").getByRole("alert")).toContainText("Not saved");
  await expect(rowPriority(page, "Patch the tarp")).toHaveValue("low");
});

test("priority can be set with the keyboard alone, and the control shows its focus", async ({ page }) => {
  await signInNewAccount(page, "priority-keys");
  await page.goto("/inbox");
  await addItem(page, { title: "Label the bins" });
  await page.getByRole("link", { name: "Label the bins" }).focus();
  await page.keyboard.press("Tab");
  await expect(rowPriority(page, "Label the bins")).toBeFocused();
  const outline = await shownPriority(page, "Label the bins").evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe("solid");
  await expect(shownPriority(page, "Label the bins")).toHaveCSS("opacity", "1");
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  await page.keyboard.press("h");
  await saved;
  await page.reload();
  await expect(rowPriority(page, "Label the bins")).toHaveValue("high");
});

test("a finished item has no priority control on its row", async ({ page }) => {
  await signInNewAccount(page, "priority-done");
  await page.goto("/");
  await page.goto("/inbox");
  await addItem(page, { title: "Return the ladder", priority: "High" });
  // Today is cards now: the item is on the "No project" card's page, and ends up in the
  // folded "Done today" list on Today.
  await page.goto("/today/none");
  await page.locator("details.tc-fold", { hasText: "No date" }).locator("summary").click();
  await expect(rowPriority(page, "Return the ladder")).toHaveCount(1);
  await page.getByRole("checkbox", { name: "Done: Return the ladder" }).check();
  // Wait until the save has landed (the row leaves the card page) before moving on.
  await expect(page.getByRole("checkbox", { name: "Done: Return the ladder" })).toHaveCount(0);
  await page.goto("/");
  await page.locator("details.tc-done summary").click();
  const done = page.locator("details.tc-done");
  await expect(row(done, "Return the ladder")).toBeVisible();
  await expect(rowPriority(page, "Return the ladder")).toHaveCount(0);
});

test("on a 400px phone the priority control is visible, big enough to tap, and nothing scrolls sideways", async ({ page }) => {
  await signInNewAccount(page, "priority-phone");
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto("/inbox");
  await addItem(page, { title: "Sweep the trailer" });
  await addItem(page, { title: "W".repeat(200), priority: "Medium" });
  await expect(shownPriority(page, "Sweep the trailer")).toHaveCSS("opacity", "1");
  const box = await rowPriority(page, "Sweep the trailer").boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(24);
  expect(box!.width).toBeGreaterThanOrEqual(24);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400);
});

// The titles in a group, top to bottom.
const titles = (scope: Locator) => scope.getByRole("listitem").locator("a.title").allTextContents();
// The same for a folded group, whose rows are hidden until it is opened.
const foldTitles = (page: Page, name: string) => page.locator("details.tc-fold", { hasText: name }).locator("a.title").allTextContents();
const order = (page: Page) => page.getByRole("group", { name: "Order" });

const daysFromNow = (page: Page, n: number) =>
  page.evaluate((days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toLocaleDateString("en-CA");
  }, n);

test("lists put higher priority first inside each group; the switch goes to date order and back (checks 65, 66)", async ({ page }) => {
  await signInNewAccount(page, "priority-order");
  await page.goto("/inbox");
  await page.goto("/");
  await page.goto("/inbox");
  await addItem(page, { title: "Undated none" });
  await addItem(page, { title: "Undated low", priority: "Low" });
  await addItem(page, { title: "Undated high", priority: "High" });
  await addItem(page, { title: "Overdue low", priority: "Low", date: await daysFromNow(page, -2) });

  await page.goto("/today/none");
  await expect(row(group(page, "Overdue"), "Overdue low")).toBeVisible();
  await expect.poll(() => foldTitles(page, "No date")).toEqual(["Undated high", "Undated low", "Undated none"]);
  // Overdue comes before the folded No date group.
  const overdueTop = (await group(page, "Overdue").boundingBox())!.y;
  const folded = (await page.locator("details.tc-fold", { hasText: "No date" }).boundingBox())!.y;
  expect(overdueTop).toBeLessThan(folded);

  // The other lists follow the same order.
  await page.goto("/inbox");
  await expect.poll(() => titles(group(page, "To sort"))).toEqual(["Undated high", "Overdue low", "Undated low", "Undated none"]);
  await page.goto("/everything");
  await expect.poll(() => titles(group(page, "Items"))).toEqual(["Undated high", "Overdue low", "Undated low", "Undated none"]);

  // Date order, on every list, after a reload too.
  await expect(order(page).getByRole("button", { name: "Priority" })).toHaveAttribute("aria-pressed", "true");
  await order(page).getByRole("button", { name: "Date" }).click();
  const byDate = ["Overdue low", "Undated none", "Undated low", "Undated high"];
  await expect.poll(() => titles(group(page, "Items"))).toEqual(byDate);
  await page.reload();
  await expect(order(page).getByRole("button", { name: "Date" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => titles(group(page, "Items"))).toEqual(byDate);
  await page.goto("/today/none");
  await expect.poll(() => foldTitles(page, "No date")).toEqual(["Undated none", "Undated low", "Undated high"]);

  await order(page).getByRole("button", { name: "Priority" }).click();
  await expect.poll(() => foldTitles(page, "No date")).toEqual(["Undated high", "Undated low", "Undated none"]);
});

test("a project's next step is its highest-priority item that isn't waiting (check 67)", async ({ page }) => {
  await signInNewAccount(page, "priority-next");
  await page.goto("/projects/new");
  await page.getByLabel("Name").fill("Weekend Hauling");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Weekend Hauling" })).toBeVisible();
  await addItem(page, { title: "Wash the truck" });
  await addItem(page, { title: "Renew the insurance", priority: "High" });
  await expect.poll(() => titles(group(page, "To-dos and reminders"))).toEqual(["Renew the insurance", "Wash the truck"]);

  const next = () => page.getByRole("region", { name: "Projects" }).getByRole("link", { name: /^Weekend Hauling:/ }).locator(".tc-top");
  await page.goto("/projects");
  await expect(next()).toHaveText("Renew the insurance");

  await page.getByRole("region", { name: "Projects" }).getByRole("link", { name: /^Weekend Hauling:/ }).click();
  await page.getByRole("link", { name: "Renew the insurance", exact: true }).click();
  await page.getByLabel("Item to wait on").selectOption({ label: "Wash the truck" });
  await page.locator(".wait-add").getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("button", { name: "Stop waiting on Wash the truck" })).toBeVisible();
  await page.goto("/projects");
  await expect(next()).toHaveText("Wash the truck");
});

test("after a priority change moves a row, the keyboard stays on that row", async ({ page }) => {
  await signInNewAccount(page, "priority-focus");
  await page.goto("/inbox");
  for (const title of ["One", "Two", "Three"]) await addItem(page, { title });
  await rowPriority(page, "Three").focus();
  await page.keyboard.press("h");
  await expect.poll(() => titles(group(page, "To sort"))).toEqual(["Three", "One", "Two"]);
  await expect(rowPriority(page, "Three")).toBeFocused();
});
