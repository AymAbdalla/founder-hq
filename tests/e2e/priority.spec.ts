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
  await page.goto("/");
  await expect(rowPriority(page, "Return the ladder")).toHaveCount(1);
  await page.getByRole("checkbox", { name: "Done: Return the ladder" }).check();
  await expect(row(group(page, "Done today"), "Return the ladder")).toBeVisible();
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
