import { expect, test, type Locator, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slices 61 to 65 (spec P74): the scratch pad is a column beside every page. It stays open
// while you move around, saves as you type, and folds away. On a phone a Note button opens it.

const owner = (email: string) => `(select id from auth.users where email = ${sqlText(email)})`;
const projectId = (email: string, name: string) =>
  String(sqlRows(`select id from public.projects where account_id = ${owner(email)} and name = ${sqlText(name)}`)[0].id);
const addProject = (email: string, name: string) => localSql(`insert into public.projects (account_id, name, status) values (${owner(email)}, ${sqlText(name)}, 'active')`);
const stored = (email: string) => sqlRows(`select title, body, kind, pinned, project_id::text as project_id from public.notes where account_id = ${owner(email)} order by created_at, id`);

const pad = (page: Page) => page.getByRole("complementary", { name: "Scratch pad" });
const words = (page: Page) => pad(page).getByRole("textbox", { name: "Note", exact: true });
const listed = (page: Page) => pad(page).getByRole("list", { name: /^Notes/ }).getByRole("listitem");
const saved = (page: Page) => expect(pad(page).getByRole("status")).toContainText("Saved");
const rail = (page: Page, name: string) => page.locator("aside.rail").getByRole("link", { name, exact: true });

async function write(page: Page, text: string) {
  await pad(page).getByRole("button", { name: "New note" }).click();
  await words(page).fill(text);
  await saved(page);
}
const back = (page: Page) => pad(page).getByRole("button", { name: "All notes" }).click();
const width = async (box: Locator) => (await box.boundingBox())!.width;

test.describe("slice 61: always there", () => {
  test("the pad is open beside every page, keeps a half-typed note while moving between pages, and saves by itself; another account sees none", async ({ page, browser }) => {
    const email = await signInNewAccount(page, "pad-a");
    await page.goto("/board");
    await expect(pad(page)).toBeVisible();
    await expect(pad(page)).toContainText("No notes yet.");

    // Typing saves without a Save button and without leaving the page.
    await pad(page).getByRole("button", { name: "New note" }).click();
    await words(page).fill("Ask the supplier about ripstop nylon");
    await saved(page);
    await expect(page).toHaveURL(/\/board$/);
    expect(stored(email)).toMatchObject([{ body: "Ask the supplier about ripstop nylon" }]);

    // Moving to another page keeps the pad open on the same note, with what is being typed.
    await words(page).pressSequentially(" and thread");
    await rail(page, "Today").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(words(page)).toHaveValue("Ask the supplier about ripstop nylon and thread");
    await rail(page, "Inbox").click();
    await expect(page).toHaveURL(/\/inbox$/);
    await expect(words(page)).toHaveValue("Ask the supplier about ripstop nylon and thread");
    await saved(page);
    expect(stored(email)).toMatchObject([{ body: "Ask the supplier about ripstop nylon and thread" }]);

    // It is one note, not one per keystroke, and it is still there after a reload.
    await back(page);
    await expect(listed(page)).toHaveCount(1);
    await page.reload();
    await expect(listed(page)).toHaveText([/Ask the supplier about ripstop nylon and thread/]);

    // A second note; opening the first again shows its words.
    await write(page, "Second thought");
    await back(page);
    await expect(listed(page)).toHaveCount(2);
    await listed(page).filter({ hasText: "ripstop" }).getByRole("button").click();
    await expect(words(page)).toHaveValue("Ask the supplier about ripstop nylon and thread");

    // Another account sees none of these notes.
    const other = await browser.newContext();
    const pageB = await other.newPage();
    await signInNewAccount(pageB, "pad-b");
    await pageB.goto("/board");
    await expect(pad(pageB)).toContainText("No notes yet.");
    await expect(pad(pageB)).not.toContainText("supplier");
    await other.close();
  });

  test("the pad folds away to a tab, the page takes the room, and the choice is remembered", async ({ page }) => {
    await signInNewAccount(page, "pad-fold");
    await page.goto("/board");
    const main = page.locator("div.main");
    const open = await width(main);
    await pad(page).getByRole("button", { name: "Fold the scratch pad away" }).click();
    await expect(pad(page)).toBeHidden();
    const tab = page.getByRole("button", { name: "Scratch pad", exact: true });
    await expect(tab).toBeFocused();
    expect(await width(main)).toBeGreaterThan(open + 300);
    await page.reload();
    await expect(pad(page)).toBeHidden();
    await tab.click();
    await expect(pad(page)).toBeVisible();
    await page.reload();
    await expect(pad(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("on a narrower computer screen the pad slides over the page instead of squeezing it", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await signInNewAccount(page, "pad-narrow");
    await page.goto("/board");
    const main = page.locator("div.main");
    const open = await width(main);
    await pad(page).getByRole("button", { name: "Fold the scratch pad away" }).click();
    expect(await width(main)).toBe(open);
  });

  test("on a phone the Note button is above the tabs, opens the pad over the whole screen, and nothing scrolls sideways", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInNewAccount(page, "pad-phone");
    await page.goto("/inbox");
    await expect(pad(page)).toBeHidden();
    const fab = page.getByRole("button", { name: "Note", exact: true });
    const button = (await fab.boundingBox())!;
    const tabs = (await page.locator("nav.tabbar").boundingBox())!;
    expect(button.y + button.height).toBeLessThanOrEqual(tabs.y);
    expect(button.height).toBeGreaterThanOrEqual(40);
    await fab.click();
    const box = (await pad(page).boundingBox())!;
    expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, 390, 844]);
    await write(page, "A long unbroken note " + "w".repeat(120));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await pad(page).getByRole("button", { name: "Close the scratch pad" }).click();
    await expect(pad(page)).toBeHidden();
    await expect(fab).toBeFocused();
    // A phone starts with the pad closed on every page, and the note is there when it opens.
    await page.goto("/");
    await expect(pad(page)).toBeHidden();
    await fab.click();
    await expect(listed(page)).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test("a note over 10,000 characters is refused in words and the text is kept; an emptied note is not saved; a note can be deleted", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-limits");
    await page.goto("/board");
    await pad(page).getByRole("button", { name: "New note" }).click();
    const long = "n".repeat(10001);
    await words(page).fill(long);
    await expect(pad(page).getByRole("alert")).toHaveText("Keep the note to 10,000 characters or fewer. This one has 10,001.");
    await expect(pad(page)).toContainText("10,001 of 10,000 characters");
    await expect(words(page)).toHaveValue(long);
    expect(stored(email)).toEqual([]);
    // One character fewer is saved.
    await words(page).press("Backspace");
    await saved(page);
    expect(stored(email)).toHaveLength(1);
    // Emptying a saved note keeps the last saved words and says why.
    await words(page).fill("");
    await expect(pad(page).getByRole("alert")).toHaveText("Write a title or a few words first.");
    expect(stored(email)).toMatchObject([{ body: "n".repeat(10000) }]);
    await back(page);

    await write(page, "Keep this one");
    await back(page);
    await expect(listed(page)).toHaveCount(2);
    // Delete asks first, then removes only that note.
    await listed(page).filter({ hasText: "nnnn" }).getByRole("button").click();
    await pad(page).locator("summary", { hasText: "Delete" }).click();
    await pad(page).getByRole("button", { name: "Delete note" }).click();
    await expect(listed(page)).toHaveText([/Keep this one/]);
    await page.reload();
    await expect(listed(page)).toHaveCount(1);
    expect(stored(email)).toMatchObject([{ body: "Keep this one" }]);
  });

  test("a note becomes a task in the chosen project or the Inbox, and stays, marked with the task (check 118)", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-task");
    addProject(email, "Kite Shop");
    const kite = projectId(email, "Kite Shop");
    await page.goto("/board");
    await write(page, "Ask the supplier about ripstop nylon\nThey close at four");
    await pad(page).getByLabel("Where the task goes").selectOption({ label: "Kite Shop" });
    await pad(page).getByRole("button", { name: "Make a task" }).click();
    await expect(pad(page)).toContainText("Made into a task: Ask the supplier about ripstop nylon");
    await expect(pad(page).getByRole("button", { name: "Make a task" })).toHaveCount(0);
    expect(sqlRows(`select project_id::text as project_id, title, notes, kind, state from public.items where account_id = ${owner(email)}`)).toEqual([
      { project_id: kite, title: "Ask the supplier about ripstop nylon", notes: "Ask the supplier about ripstop nylon\nThey close at four", kind: "todo", state: "todo" },
    ]);
    // The board behind the pad shows the new task without a reload.
    await expect(page.getByRole("region", { name: /^Ready/ }).getByRole("listitem").filter({ hasText: "Ask the supplier about ripstop nylon" })).toBeVisible();
    // The mark is a link to the task, and the list says which notes became tasks.
    await back(page);
    await expect(listed(page)).toContainText(["Task: Ask the supplier about ripstop nylon"]);
    await write(page, "Third thought");
    await pad(page).getByRole("button", { name: "Make a task" }).click();
    await expect(pad(page)).toContainText("Made into a task: Third thought");
    expect(sqlRows(`select project_id from public.items where account_id = ${owner(email)} and title = 'Third thought'`)).toEqual([{ project_id: null }]);
    await pad(page).getByRole("link", { name: "Third thought" }).click();
    await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
    await expect(pad(page)).toBeVisible();
  });

  test("the Scratch pad page is the same pad at full width, with no second copy beside it", async ({ page }) => {
    await signInNewAccount(page, "pad-wide");
    await page.goto("/board");
    await write(page, "Written beside the board");
    await rail(page, "Scratch pad").click();
    await expect(page.getByRole("heading", { level: 1, name: "Scratch pad" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Scratch pad" })).toHaveCount(0);
    const wide = page.getByRole("region", { name: "Scratch pad" });
    // The note that was open beside the board is still open here, next to the list.
    await expect(wide.getByRole("textbox", { name: "Note", exact: true })).toHaveValue("Written beside the board");
    await expect(wide.getByRole("list", { name: /^Notes/ }).getByRole("listitem")).toHaveCount(1);
    expect((await wide.boundingBox())!.width).toBeGreaterThan(700);
  });
});
