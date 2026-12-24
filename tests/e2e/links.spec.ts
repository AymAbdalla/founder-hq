import { expect, test, type Page } from "@playwright/test";
import { signInNewAccount } from "../support/session";

// Plan slice 42: links read both ways. Spec 3.3 ("Waiting on", "holding up"), check 111.

const addBox = (page: Page) => page.getByRole("form", { name: "Add an item" });

async function newProject(page: Page, name: string) {
  await page.goto("/projects/new");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return new URL(page.url()).pathname;
}

async function addItem(page: Page, title: string) {
  const box = addBox(page);
  await box.getByLabel("New item").fill(title);
  await box.getByRole("button", { name: "Add" }).click();
  await expect(box.getByRole("status")).toContainText(`Added “${title}”`);
}

const openItem = async (page: Page, title: string) => {
  await page.getByRole("link", { name: title, exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
};

test("a link added from the blocker's page shows on both tasks, and the reverse link is refused (check 111)", async ({ page }) => {
  await signInNewAccount(page, "links-both");
  const project = await newProject(page, "Kite Shop");
  await addItem(page, "Order the fabric");
  await addItem(page, "Sew the first kite");

  // From Y's page (the blocker): say that X waits on it.
  await openItem(page, "Order the fabric");
  const holds = page.getByRole("region", { name: "Holding up" });
  await expect(holds).toContainText("Nothing is waiting on this.");
  await holds.getByLabel("Item that waits on this").selectOption({ label: "Sew the first kite" });
  await holds.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Holding up: Sew the first kite")).toBeVisible();
  await expect(holds.getByRole("link", { name: "Sew the first kite" })).toBeVisible();

  // X shows what it waits on; the project list says both in words.
  await holds.getByRole("link", { name: "Sew the first kite" }).click();
  await expect(page.getByText("Waiting on: Order the fabric")).toBeVisible();
  await page.goto(project);
  const rows = page.getByRole("region", { name: "To-dos and reminders" });
  await expect(rows.getByRole("listitem").filter({ hasText: "Sew the first kite" })).toContainText("Waiting on: Order the fabric");
  await expect(rows.getByRole("listitem").filter({ hasText: "Order the fabric" }).first()).toContainText("Holding up 1");

  // The other way round would be a loop.
  await openItem(page, "Sew the first kite");
  const holdsX = page.getByRole("region", { name: "Holding up" });
  await holdsX.getByLabel("Item that waits on this").selectOption({ label: "Order the fabric" });
  await holdsX.getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That would make these items wait on each other." })).toBeVisible();
  await expect(holdsX).toContainText("Nothing is waiting on this.");

  // Removing it from the blocker's page clears both sides.
  await page.goto(project);
  await openItem(page, "Order the fabric");
  await page.getByRole("button", { name: "Sew the first kite no longer waits on this" }).click();
  await expect(page.getByRole("region", { name: "Holding up" })).toContainText("Nothing is waiting on this.");
  await page.goto(project);
  await expect(rows.getByRole("listitem").filter({ hasText: "Sew the first kite" })).not.toContainText("Waiting on");
});

test("another account sees none of the links", async ({ page, browser }) => {
  await signInNewAccount(page, "links-a");
  await newProject(page, "Glider");
  await addItem(page, "Cut the wings");
  await addItem(page, "Glue the wings");
  await openItem(page, "Cut the wings");
  const holds = page.getByRole("region", { name: "Holding up" });
  await holds.getByLabel("Item that waits on this").selectOption({ label: "Glue the wings" });
  await holds.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Holding up: Glue the wings")).toBeVisible();
  const address = new URL(page.url()).pathname;

  const other = await (await browser.newContext()).newPage();
  await signInNewAccount(other, "links-b");
  await other.goto(address);
  await expect(other.getByText("Glue the wings")).toHaveCount(0);
  await expect(other.getByText("Cut the wings")).toHaveCount(0);
});

// Plan slice 43: the flow chart (spec P73, check 117).
async function waitOn(page: Page, project: string, task: string, blocker: string) {
  await page.goto(project);
  await openItem(page, task);
  const waits = page.getByRole("region", { name: "Waiting on" });
  await waits.getByLabel("Item to wait on").selectOption({ label: blocker });
  await waits.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText(`Waiting on: ${blocker}`)).toBeVisible();
}

test("a project's flow chart draws A, B, C left to right and lists the same three (check 117)", async ({ page }) => {
  await signInNewAccount(page, "flow-chain");
  const project = await newProject(page, "Bakery Site");
  for (const title of ["Pick the oven", "Bake a test loaf", "Photograph the loaf", "Water the plants"]) await addItem(page, title);
  await waitOn(page, project, "Bake a test loaf", "Pick the oven");
  await waitOn(page, project, "Photograph the loaf", "Bake a test loaf");

  await page.goto(project);
  await page.getByRole("link", { name: "Flow chart" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Flow chart" })).toBeVisible();

  const chart = page.getByRole("img", { name: /Flow chart of 3 linked tasks/ });
  await expect(chart).toBeVisible();
  const left = async (title: string) => (await chart.locator("a", { hasText: title }).boundingBox())!.x;
  const [a, b, c] = [await left("Pick the oven"), await left("Bake a test loaf"), await left("Photograph the loaf")];
  expect(a).toBeLessThan(b);
  expect(b).toBeLessThan(c);
  await expect(chart.locator("a", { hasText: "Pick the oven" })).toContainText("Ready");
  await expect(chart.locator("a", { hasText: "Bake a test loaf" })).toContainText("Waiting");

  const list = page.getByRole("region", { name: /The same as a list/ });
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(list.getByRole("listitem").nth(0)).toContainText("Pick the oven");
  await expect(list.getByRole("listitem").nth(1)).toContainText("Bake a test loaf");
  await expect(list.getByRole("listitem").nth(1)).toContainText("after Pick the oven");
  await expect(list.getByRole("listitem").nth(2)).toContainText("Photograph the loaf");
  await expect(page.getByText("1 open task has no links and is not shown here.")).toBeVisible();

  // A box is a link to its task.
  await chart.locator("a", { hasText: "Bake a test loaf" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Bake a test loaf" })).toBeVisible();
});

test("at phone width the flow chart scrolls inside its box, not the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await signInNewAccount(page, "flow-phone");
  const project = await newProject(page, "Long Chain");
  const titles = ["Step one", "Step two", "Step three", "Step four"];
  for (const title of titles) await addItem(page, title);
  for (let i = 1; i < titles.length; i++) await waitOn(page, project, titles[i], titles[i - 1]);
  await page.goto(`${project}/flow`);
  await expect(page.getByRole("img", { name: /Flow chart of 4 linked tasks/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(await page.locator(".flowbox").evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
});
