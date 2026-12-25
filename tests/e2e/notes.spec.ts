import { expect, test, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slice 47 (spec P74, check 118): the scratch pad at /notes and the Note button on every
// page. A note is saved without leaving the page, listed newest first, shown as plain text,
// can be made into a to-do (it stays, marked) and can be deleted.

const owner = (email: string) => `(select id from auth.users where email = ${sqlText(email)})`;
const projectId = (email: string, name: string) =>
  String(sqlRows(`select id from public.projects where account_id = ${owner(email)} and name = ${sqlText(name)}`)[0].id);

const fab = (page: Page) => page.getByRole("button", { name: "Note", exact: true });
const panel = (page: Page) => page.getByRole("dialog", { name: "Quick note" });
const notes = (page: Page) => page.getByRole("list", { name: "Notes, newest first" }).getByRole("listitem");

async function jot(page: Page, text: string) {
  await fab(page).click();
  await panel(page).getByRole("textbox", { name: "Note" }).fill(text);
  await panel(page).getByRole("button", { name: "Save note" }).click();
  await expect(panel(page).getByRole("status")).toContainText("Saved to the scratch pad.");
  await expect(panel(page).getByRole("textbox", { name: "Note" })).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(fab(page)).toBeFocused();
}

test("notes saved from the board, a project page and Today are on the scratch pad; one becomes a to-do in the chosen project; another account sees none (check 118)", async ({ page, browser }) => {
  const email = await signInNewAccount(page, "notes-a");
  localSql(`insert into public.projects (account_id, name, status) values (${owner(email)}, 'Kite Shop', 'active')`);
  const kite = projectId(email, "Kite Shop");

  // From the board, without leaving it.
  await page.goto("/board");
  await jot(page, "Ask the supplier about ripstop nylon\nThey close at four");
  await expect(page).toHaveURL(/\/board$/);
  // From a project page.
  await page.goto(`/projects/${kite}`);
  await jot(page, "<b>Bold idea</b>: a kite-making class");
  await expect(page).toHaveURL(new RegExp(`/projects/${kite}$`));
  // From Today.
  await page.goto("/");
  await jot(page, "Third thought from Today");

  // The scratch pad lists all three, newest first, as plain text.
  await page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Scratch pad" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Scratch pad" })).toBeVisible();
  await expect(notes(page)).toHaveCount(3);
  await expect(notes(page).locator(".note-body")).toHaveText(["Third thought from Today", "<b>Bold idea</b>: a kite-making class", "Ask the supplier about ripstop nylon\nThey close at four"]);
  await expect(page.locator(".note-body b")).toHaveCount(0);

  // Make the first-written note into a to-do in Kite Shop.
  const supplier = notes(page).filter({ hasText: "Ask the supplier" });
  await supplier.getByLabel("Where the task goes").selectOption({ label: "Kite Shop" });
  await supplier.getByRole("button", { name: "Make task" }).click();
  const made = notes(page).filter({ hasText: "Ask the supplier" });
  await expect(made).toContainText("Made into a task: Ask the supplier about ripstop nylon");
  await expect(made.getByRole("button", { name: "Make task" })).toHaveCount(0);
  await expect(notes(page)).toHaveCount(3);
  const item = sqlRows(`select project_id::text as project_id, title, notes, kind, state from public.items where account_id = ${owner(email)}`);
  expect(item).toEqual([{ project_id: kite, title: "Ask the supplier about ripstop nylon", notes: "Ask the supplier about ripstop nylon\nThey close at four", kind: "todo", state: "todo" }]);
  // The mark is a link to the item, and the item is on the board under Ready.
  await made.getByRole("link", { name: "Ask the supplier about ripstop nylon" }).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await page.goto("/board");
  await expect(page.getByRole("region", { name: /^Ready/ }).getByRole("listitem").filter({ hasText: "Ask the supplier about ripstop nylon" })).toBeVisible();

  // A note with no project chosen goes to the Inbox.
  await page.goto("/notes");
  await notes(page).filter({ hasText: "Third thought" }).getByRole("button", { name: "Make task" }).click();
  await expect(notes(page).filter({ hasText: "Third thought" })).toContainText("Made into a task: Third thought from Today");
  expect(sqlRows(`select project_id from public.items where account_id = ${owner(email)} and title = 'Third thought from Today'`)).toEqual([{ project_id: null }]);

  // Another account sees none of these notes.
  const other = await browser.newContext();
  const pageB = await other.newPage();
  await signInNewAccount(pageB, "notes-b");
  await pageB.goto("/notes");
  await expect(pageB.getByText("No notes yet.")).toBeVisible();
  await expect(pageB.getByRole("main")).not.toContainText("supplier");
  await other.close();
});

test("a note over 2,000 characters is refused in words and the text is kept; an empty one too; a note can be deleted", async ({ page }) => {
  const email = await signInNewAccount(page, "notes-limits");
  await page.goto("/notes");
  const add = page.getByRole("form", { name: "Add a note" });
  const box = add.getByRole("textbox", { name: "Note" });

  await add.getByRole("button", { name: "Save note" }).click();
  await expect(add.getByRole("alert")).toHaveText("Write something first.");

  const long = "n".repeat(2001);
  await box.fill(long);
  await expect(add).toContainText("2,001 of 2,000 characters");
  await add.getByRole("button", { name: "Save note" }).click();
  await expect(add.getByRole("alert")).toHaveText("Keep the note to 2,000 characters or fewer. This one has 2,001.");
  await expect(box).toHaveValue(long);
  expect(sqlRows(`select count(*)::int as n from public.notes where account_id = ${owner(email)}`)).toEqual([{ n: 0 }]);

  // One character fewer is saved.
  await box.fill("n".repeat(2000));
  await add.getByRole("button", { name: "Save note" }).click();
  await expect(add.getByRole("status")).toContainText("Saved to the scratch pad.");
  await expect(box).toHaveValue("");
  await box.fill("Keep this one");
  await add.getByRole("button", { name: "Save note" }).click();
  await expect(notes(page)).toHaveCount(2);

  // Delete asks first, then removes only that note.
  const doomed = notes(page).filter({ hasText: "nnnn" });
  await doomed.locator("summary", { hasText: "Delete" }).click();
  await doomed.getByRole("button", { name: "Delete note" }).click();
  await expect(notes(page)).toHaveCount(1);
  await expect(notes(page).locator(".note-body")).toHaveText(["Keep this one"]);
  await page.reload();
  await expect(notes(page)).toHaveCount(1);
});

test("on a phone the Note button is on the page above the tabs, the panel fits, and the scratch pad does not scroll sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInNewAccount(page, "notes-phone");
  await page.goto("/inbox");
  const button = await fab(page).boundingBox();
  const tabs = await page.locator("nav.tabbar").boundingBox();
  expect(button!.y + button!.height).toBeLessThanOrEqual(tabs!.y);
  expect(button!.height).toBeGreaterThanOrEqual(40);
  await jot(page, "A long unbroken note " + "w".repeat(120));
  await fab(page).click();
  const box = await panel(page).boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  await panel(page).getByRole("status").waitFor();
  await page.goto("/notes");
  await expect(notes(page)).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
