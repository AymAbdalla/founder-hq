import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slices 61 to 65 (spec P74): the scratch pad is beside every page. It stays open while
// you move around, saves as you type, and folds away. On a phone a Note button opens it.
// Since docs/plans/scratch-pad-box.md it is a box and not a column: open in the empty space
// beside the page on a very wide screen, and in the bottom right corner on a narrower one.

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

// The box stands open beside the page from 1960px of screen. Most of these tests use a screen that wide.
test.use({ viewport: { width: 2000, height: 1000 } });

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
    await expect(words(page)).toHaveText("Ask the supplier about ripstop nylon and thread");
    await rail(page, "Inbox").click();
    await expect(page).toHaveURL(/\/inbox$/);
    await expect(words(page)).toHaveText("Ask the supplier about ripstop nylon and thread");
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
    await expect(words(page)).toHaveText("Ask the supplier about ripstop nylon and thread");

    // Another account sees none of these notes.
    const other = await browser.newContext();
    const pageB = await other.newPage();
    await signInNewAccount(pageB, "pad-b");
    await pageB.goto("/board");
    await expect(pad(pageB)).toContainText("No notes yet.");
    await expect(pad(pageB)).not.toContainText("supplier");
    await other.close();
  });

  test("on a very wide screen the pad is an open box in the empty space: clear of the page and the screen edge, in view while scrolling", async ({ page }) => {
    for (const screen of [1960, 2000, 2560]) {
      await page.setViewportSize({ width: screen, height: 1000 });
      await signInNewAccount(page, `pad-box-${screen}`);
      await page.goto("/board");
      await expect(pad(page)).toBeVisible();
      const box = (await pad(page).boundingBox())!;
      const content = (await page.locator("main.page").boundingBox())!;
      expect(box.x, `clear of the page at ${screen}`).toBeGreaterThanOrEqual(content.x + content.width);
      expect(screen - (box.x + box.width), `clear of the screen edge at ${screen}`).toBeGreaterThanOrEqual(16);
      expect(box.y).toBeGreaterThanOrEqual(16);
      expect(box.y + box.height).toBeLessThanOrEqual(1000 - 16);
      expect(box.width).toBe(440);
      // The page keeps its full width beside it.
      expect(content.width).toBe(1220);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // It stays where it is while the page scrolls.
      await page.goto("/settings");
      await page.evaluate(() => window.scrollTo(0, 400));
      expect((await pad(page).boundingBox())!.y).toBe(box.y);
    }
  });

  test("the box folds down to its title bar in the same place, the title bar opens it again, and the choice is remembered", async ({ page }) => {
    await signInNewAccount(page, "pad-fold");
    await page.goto("/board");
    const open = (await pad(page).boundingBox())!;
    await pad(page).getByRole("button", { name: "Fold the scratch pad away" }).click();
    await expect(pad(page)).toBeHidden();
    const bar = page.getByRole("button", { name: "Scratch pad", exact: true });
    await expect(bar).toBeFocused();
    const folded = (await bar.boundingBox())!;
    expect(folded.y).toBe(open.y);
    expect(folded.x + folded.width).toBe(open.x + open.width);
    expect(folded.height).toBeLessThanOrEqual(48);
    await page.reload();
    await expect(pad(page)).toBeHidden();
    await bar.click();
    await expect(pad(page)).toBeVisible();
    expect((await pad(page).boundingBox())!).toEqual(open);
    await page.reload();
    await expect(pad(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("the strip in the box has a circle for each note, one to add a note and one for search and the list", async ({ page }) => {
    await signInNewAccount(page, "pad-strip");
    await page.goto("/board");
    const strip = pad(page).getByRole("navigation", { name: "Jump to a note" });
    await expect(strip.getByRole("button", { name: /^Open: / })).toHaveCount(0);
    await write(page, "Ripstop order");
    await back(page);
    await write(page, "Zip colours\nred or teal");
    await expect(strip.getByRole("button", { name: /^Open: / })).toHaveCount(2);
    await expect(strip.getByRole("button", { name: "Open: Zip colours" })).toHaveAttribute("aria-current", "true");
    await expect(strip.getByRole("button", { name: "Open: Zip colours" })).toHaveText("Z");
    // A circle opens its note, from another note or from the list.
    await strip.getByRole("button", { name: "Open: Ripstop order" }).click();
    await expect(words(page)).toHaveText("Ripstop order");
    await expect(strip.getByRole("button", { name: "Open: Ripstop order" })).toHaveAttribute("aria-current", "true");
    await strip.getByRole("button", { name: "Search and list" }).click();
    await expect(listed(page)).toHaveCount(2);
    await expect(pad(page).getByLabel("Search the scratch pad")).toBeFocused();
    await strip.getByRole("button", { name: "Add a note" }).click();
    await expect(words(page)).toBeFocused();
    await expect(words(page)).toHaveText("");
  });

  test("on a narrower computer screen the box starts folded in the bottom right corner, opens over that corner, and keeps a half-typed note", async ({ page }) => {
    for (const screen of [1024, 1440, 1959]) {
      await page.setViewportSize({ width: screen, height: 800 });
      await signInNewAccount(page, `pad-narrow-${screen}`);
      await page.goto("/board");
      // Folded to begin with, so the page keeps all its room.
      await expect(pad(page)).toBeHidden();
      const main = page.locator("div.main");
      const before = await width(main);
      const bar = page.getByRole("button", { name: "Scratch pad", exact: true });
      const corner = (await bar.boundingBox())!;
      expect(screen - (corner.x + corner.width), `bar from the right at ${screen}`).toBe(20);
      expect(800 - (corner.y + corner.height)).toBe(20);
      await bar.click();
      await expect(pad(page)).toBeVisible();
      expect(await width(main), `page width at ${screen}`).toBe(before);
      const box = (await pad(page).boundingBox())!;
      expect(screen - (box.x + box.width)).toBe(20);
      expect(800 - (box.y + box.height)).toBe(20);
      expect(box.y).toBeGreaterThanOrEqual(16);
      // It stays up, with the words, while moving to another page.
      await pad(page).getByRole("button", { name: "New note" }).click();
      await words(page).fill("Half a thought");
      await rail(page, "Today").click();
      await expect(page).toHaveURL(/\/$/);
      await expect(words(page)).toHaveText("Half a thought");
      // Escape puts it away; a reload starts folded again.
      await page.keyboard.press("Escape");
      await expect(pad(page)).toBeHidden();
      await expect(bar).toBeFocused();
      await bar.click();
      await pad(page).getByRole("button", { name: "Fold the scratch pad away" }).click();
      await expect(pad(page)).toBeHidden();
      await page.reload();
      await expect(pad(page)).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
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
    await expect(words(page)).toHaveText(long);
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
    await expect(wide.getByRole("textbox", { name: "Note", exact: true })).toHaveText("Written beside the board");
    await expect(wide.getByRole("list", { name: /^Notes/ }).getByRole("listitem")).toHaveCount(1);
    expect((await wide.boundingBox())!.width).toBeGreaterThan(700);
  });
});

const tagsOf = (page: Page) => ({ project: pad(page).getByLabel("Project", { exact: true }), kind: pad(page).getByLabel("Type", { exact: true }) });
const group = (page: Page, day: string) => pad(page).getByRole("list", { name: `Notes, ${day}`, exact: true }).getByRole("listitem");
// A note written some days ago, straight into the local database.
const oldNote = (email: string, body: string, daysAgo: number, more = "") =>
  localSql(`insert into public.notes (account_id, body, created_at ${more ? ", " + more.split("=")[0] : ""}) values (${owner(email)}, ${sqlText(body)}, now() - interval '${daysAgo} days' ${more ? ", " + more.split("=")[1] : ""})`);

test.describe("slice 62: tags and dates", () => {
  test("a note takes a project, a type, both or neither; one started on a project page carries that project", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-tags");
    addProject(email, "Kite Shop");
    addProject(email, "Night Bakery");
    const kite = projectId(email, "Kite Shop");
    await page.goto(`/projects/${kite}`);
    await pad(page).getByRole("button", { name: "New note" }).click();
    await expect(tagsOf(page).project).toHaveValue(kite);
    await expect(tagsOf(page).kind).toHaveValue("");
    await words(page).fill("Sell repair kits too");
    await tagsOf(page).kind.selectOption({ label: "Idea" });
    await saved(page);
    expect(stored(email)).toMatchObject([{ body: "Sell repair kits too", kind: "idea", project_id: kite }]);

    // On a page that is not a project, a new note starts with neither.
    await rail(page, "Board").click();
    await back(page);
    await write(page, "Plain thought");
    await expect(tagsOf(page).project).toHaveValue("");
    // Tags can be changed and taken away again, and that saves too.
    await tagsOf(page).project.selectOption({ label: "Night Bakery" });
    await tagsOf(page).kind.selectOption({ label: "Later" });
    await saved(page);
    expect(stored(email)[1]).toMatchObject({ kind: "later", project_id: projectId(email, "Night Bakery") });
    await tagsOf(page).project.selectOption({ label: "No project" });
    await tagsOf(page).kind.selectOption({ label: "No type" });
    await saved(page);
    expect(stored(email)[1]).toMatchObject({ kind: null, project_id: null });

    // The list shows each note's tags.
    await back(page);
    const kit = listed(page).filter({ hasText: "Sell repair kits too" });
    await expect(kit.locator(".pad-pill")).toHaveText(["Kite Shop", "Idea"]);
    await expect(listed(page).filter({ hasText: "Plain thought" }).locator(".pad-pill")).toHaveCount(0);
  });

  test("notes are grouped by the day they were last edited, newest day first, each with when it was edited", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-days");
    oldNote(email, "From yesterday", 1);
    oldNote(email, "From last week", 6);
    oldNote(email, "Also from last week", 6);
    await page.goto("/board");
    await write(page, "From today");
    await back(page);
    const heads = pad(page).locator(".pad-day");
    await expect(heads).toHaveCount(3);
    await expect(heads.nth(0)).toHaveText("Today");
    await expect(heads.nth(1)).toHaveText("Yesterday");
    await expect(heads.nth(2)).toHaveText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Z][a-z]{2} \d{1,2}(, \d{4})?$/);
    await expect(group(page, "Today")).toHaveText([/From today/]);
    await expect(group(page, "Today").locator(".pad-when")).toHaveText(/^\d{1,2}:\d{2} (AM|PM)$/);
    await expect(group(page, "Yesterday")).toHaveText([/From yesterday/]);
    await expect(group(page, "Yesterday").locator(".pad-when")).toHaveText(/^[A-Z][a-z]{2} \d{1,2}(, \d{4})?$/);
    // Editing an old note moves it to Today.
    await listed(page).filter({ hasText: "From yesterday" }).getByRole("button").click();
    await words(page).pressSequentially(" and more");
    await saved(page);
    await back(page);
    await expect(heads).toHaveText(["Today", /,/]);
    await expect(group(page, "Today")).toHaveCount(2);
  });
});

test.describe("slice 63: finding things", () => {
  test("search and the two filters narrow the list together, and say so when nothing matches", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-find");
    addProject(email, "Kite Shop");
    const kite = projectId(email, "Kite Shop");
    localSql(`insert into public.notes (account_id, body, kind, project_id) values
      (${owner(email)}, 'Sell repair kits', 'idea', ${sqlText(kite)}),
      (${owner(email)}, 'Kite festival dates', 'note', ${sqlText(kite)}),
      (${owner(email)}, 'Repair the bakery sign', 'idea', null),
      (${owner(email)}, 'Podcast, some day', 'later', null)`);
    await page.goto("/board");
    await expect(listed(page)).toHaveCount(4);
    await expect(pad(page).locator(".pad-foot-note")).toHaveText("4 notes");

    const search = pad(page).getByRole("searchbox", { name: "Search the scratch pad" });
    await search.fill("REPAIR");
    await expect(listed(page)).toHaveCount(2);
    await expect(pad(page).locator(".pad-foot-note")).toHaveText("2 of 4 notes");
    const kinds = pad(page).getByRole("group", { name: "Type" });
    await expect(kinds.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    await kinds.getByRole("button", { name: "Ideas" }).click();
    await expect(listed(page)).toHaveCount(2);
    await pad(page).getByLabel("Filter by project").selectOption({ label: "Kite Shop" });
    await expect(listed(page)).toHaveText([/Sell repair kits/]);
    await pad(page).getByLabel("Filter by project").selectOption({ label: "No project" });
    await expect(listed(page)).toHaveText([/Repair the bakery sign/]);
    await search.fill("zebra");
    await expect(listed(page)).toHaveCount(0);
    await expect(pad(page)).toContainText("Nothing matches. Clear the search or the filters.");
    // The filters are still set after opening a note and coming back, and after changing page.
    await search.fill("");
    await kinds.getByRole("button", { name: "Later" }).click();
    await pad(page).getByLabel("Filter by project").selectOption({ label: "All projects" });
    await listed(page).getByRole("button").click();
    await rail(page, "Today").click();
    await back(page);
    await expect(kinds.getByRole("button", { name: "Later" })).toHaveAttribute("aria-pressed", "true");
    await expect(listed(page)).toHaveText([/Podcast, some day/]);
  });

  test("a pinned note stays at the top under Pinned, whatever its date, and can be unpinned", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-pin");
    oldNote(email, "Old but important", 9);
    await page.goto("/board");
    await write(page, "Newer note");
    await back(page);
    await expect(listed(page)).toHaveText([/Newer note/, /Old but important/]);
    await listed(page).filter({ hasText: "Old but important" }).getByRole("button").click();
    const pin = pad(page).getByRole("button", { name: "Pin this note" });
    await expect(pin).toHaveAttribute("aria-pressed", "false");
    await pin.click();
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => stored(email).find((n) => n.body === "Old but important")?.pinned).toBe(true);
    await back(page);
    await expect(pad(page).locator(".pad-day").first()).toHaveText("Pinned");
    await expect(group(page, "Pinned")).toHaveText([/Old but important/]);
    await expect(listed(page)).toHaveText([/Old but important/, /Newer note/]);
    // Pinning is not an edit: the note keeps its old date.
    await expect(group(page, "Pinned").locator(".pad-when")).toHaveText(/^[A-Z][a-z]{2} \d{1,2}(, \d{4})?$/);
    await page.reload();
    await expect(group(page, "Pinned")).toHaveCount(1);
    await group(page, "Pinned").getByRole("button").click();
    await pad(page).getByRole("button", { name: "Pin this note" }).click();
    await back(page);
    await expect(pad(page).locator(".pad-day")).not.toContainText(["Pinned"]);
    await expect(listed(page)).toHaveText([/Newer note/, /Old but important/]);
  });
});

test.describe("slice 64: writing", () => {
  test("a note has an optional title; bold, highlight and bullets are kept, and shown without any raw HTML", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-write");
    await page.goto("/board");
    await pad(page).getByRole("button", { name: "New note" }).click();
    const title = pad(page).getByRole("textbox", { name: "Title" });
    await title.fill("Pricing call");
    await saved(page);
    expect(stored(email)).toMatchObject([{ title: "Pricing call", body: "" }]);

    // Type a line, select a word, make it bold; select another, highlight it.
    const tools = pad(page).getByRole("toolbar", { name: "Formatting" });
    await words(page).click();
    await page.keyboard.type("She hates monthly fees");
    await page.keyboard.press("Home");
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowRight");
    await tools.getByRole("button", { name: "Bold" }).click();
    await page.keyboard.press("Home");
    for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
    await tools.getByRole("button", { name: "Highlight" }).click();
    await saved(page);
    expect(stored(email)).toMatchObject([{ body: "==She== **hates** monthly fees" }]);
    await expect(words(page).locator("b, strong")).toHaveText("hates");
    await expect(words(page).locator("mark")).toHaveText("She");

    // A bullet list on the next lines.
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await tools.getByRole("button", { name: "Bullet list" }).click();
    await page.keyboard.type("Flat price per 100 orders");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Invoices as PDF");
    await saved(page);
    expect(stored(email)).toMatchObject([{ body: "==She== **hates** monthly fees\n- Flat price per 100 orders\n- Invoices as PDF" }]);

    // After a reload the title and the three kinds of formatting are drawn again.
    await page.reload();
    await expect(listed(page).locator(".pad-note-title")).toHaveText("Pricing call");
    await expect(listed(page).locator(".pad-note-words")).toHaveText("She hates monthly fees · Flat price per 100 orders · Invoices as PDF");
    await listed(page).getByRole("button").click();
    await expect(title).toHaveValue("Pricing call");
    await expect(words(page).locator("b, strong")).toHaveText("hates");
    await expect(words(page).locator("mark")).toHaveText("She");
    await expect(words(page).locator("li")).toHaveText(["Flat price per 100 orders", "Invoices as PDF"]);

    // Highlight again on a highlighted word takes the highlight off.
    await words(page).locator("mark").dblclick();
    await tools.getByRole("button", { name: "Highlight" }).click();
    await saved(page);
    expect(String(stored(email)[0].body)).toMatch(/^She \*\*hates\*\* monthly fees\n/);
  });

  test("typed or pasted HTML is kept as words, never run or drawn as HTML", async ({ page, context }) => {
    const email = await signInNewAccount(page, "pad-html");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/board");
    await pad(page).getByRole("button", { name: "New note" }).click();
    await words(page).click();
    await page.keyboard.type("<b>Bold idea</b> <img src=x onerror=alert(1)>");
    await saved(page);
    expect(stored(email)).toMatchObject([{ body: "<b>Bold idea</b> <img src=x onerror=alert(1)>" }]);
    await expect(words(page).locator("b, img")).toHaveCount(0);
    // Pasting rich text from another page brings only its words.
    await page.evaluate(async () => {
      const html = new Blob(['<h1 style="color:red">Big <i>pasted</i> heading</h1><script>window.pwned = 1</script>'], { type: "text/html" });
      const text = new Blob(["Big pasted heading"], { type: "text/plain" });
      await navigator.clipboard.write([new ClipboardItem({ "text/html": html, "text/plain": text })]);
    });
    await page.keyboard.press("End");
    await page.keyboard.type(" ");
    await page.keyboard.press("ControlOrMeta+V");
    await saved(page);
    expect(stored(email)).toMatchObject([{ body: "<b>Bold idea</b> <img src=x onerror=alert(1)> Big pasted heading" }]);
    await expect(words(page).locator("h1, i, script, img, [style]")).toHaveCount(0);
    await page.reload();
    await listed(page).getByRole("button").click();
    await expect(words(page)).toHaveText("<b>Bold idea</b> <img src=x onerror=alert(1)> Big pasted heading");
    await expect(words(page).locator("b, img, h1")).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined();
  });
});

test.describe("slice 65: project pages", () => {
  test("a project's page shows its own notes, opens one in the pad, and starts a new one tagged with it", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-project");
    addProject(email, "Kite Shop");
    addProject(email, "Night Bakery");
    const kite = projectId(email, "Kite Shop");
    localSql(`insert into public.notes (account_id, title, body, kind, project_id) values
      (${owner(email)}, 'Repair kits', 'Sell **repair** kits\n- Spars\n- Line', 'idea', ${sqlText(kite)}),
      (${owner(email)}, null, 'Bakery sign is crooked', null, ${sqlText(projectId(email, "Night Bakery"))}),
      (${owner(email)}, null, 'No project at all', 'later', null)`);
    await page.goto(`/projects/${kite}`);
    const section = page.getByRole("region", { name: "Scratch pad notes" });
    // Each note is one card; a note's own bullet points are list items too, so count the cards.
    const cards = section.locator(":scope > ul > li");
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("Repair kits");
    await expect(cards.locator("strong")).toHaveText("repair");
    await expect(cards.locator("li")).toHaveText(["Spars", "Line"]);
    await expect(cards).toContainText("Idea");

    // Opening it shows it in the pad.
    await cards.getByRole("button", { name: /Repair kits/ }).click();
    await expect(pad(page).getByRole("textbox", { name: "Title" })).toHaveValue("Repair kits");
    // A new note from here is tagged with the project and appears in the section once it has words.
    await section.getByRole("button", { name: "New note here" }).click();
    await expect(tagsOf(page).project).toHaveValue(kite);
    await words(page).fill("Ask about bulk ripstop");
    await saved(page);
    await expect(cards).toHaveCount(2);
    // Making it a task offers this project first.
    await expect(pad(page).getByLabel("Where the task goes")).toHaveValue(kite);
    // Moving the note to another project takes it off this page.
    await tagsOf(page).project.selectOption({ label: "Night Bakery" });
    await saved(page);
    await expect(cards).toHaveCount(1);
    await expect(pad(page).getByLabel("Where the task goes")).toHaveValue(projectId(email, "Night Bakery"));

    // A project with no notes says so, and with the pad folded the button opens it.
    addProject(email, "Empty Shelf");
    await page.goto(`/projects/${projectId(email, "Empty Shelf")}`);
    await expect(page.getByRole("region", { name: "Scratch pad notes" })).toContainText("No notes for this project yet.");
    await pad(page).getByRole("button", { name: "Fold the scratch pad away" }).click();
    await page.getByRole("region", { name: "Scratch pad notes" }).getByRole("button", { name: "New note here" }).click();
    await expect(pad(page)).toBeVisible();
    await expect(tagsOf(page).project).toHaveValue(projectId(email, "Empty Shelf"));
  });
});

// Findings 1 to 5 of the independent check of 68bbb7a.
test.describe("nothing typed is lost", () => {
  const offline = async (context: BrowserContext, page: Page, off: boolean) => {
    await context.setOffline(off);
    // What a browser tells the page when the connection comes back.
    if (!off) await page.evaluate(() => window.dispatchEvent(new Event("online")));
  };

  test("words typed while HQ can't be reached save by themselves once it is back, and the note can't be left unsaved by accident", async ({ page, context }) => {
    const email = await signInNewAccount(page, "pad-offline");
    await page.goto("/board");
    await write(page, "First words");
    await context.setOffline(true);
    await words(page).pressSequentially(" and more");
    await expect(pad(page).getByRole("status")).toHaveText("Not saved");
    expect(stored(email)).toMatchObject([{ body: "First words" }]);

    // Leaving the note now would drop " and more": the note stays open and says so.
    await back(page);
    await expect(pad(page).getByRole("alert")).toContainText("This note is not saved yet, so it stays open.");
    await expect(words(page)).toHaveText("First words and more");
    await expect(listed(page)).toHaveCount(0);
    // Back online, it saves without another key being pressed.
    await offline(context, page, false);
    await saved(page);
    expect(stored(email)).toMatchObject([{ body: "First words and more" }]);
    await expect(pad(page).getByRole("alert")).toHaveCount(0);
    await back(page);
    await expect(listed(page)).toHaveText([/First words and more/]);

    // Try again sends it by hand, and the person can still choose to leave without saving.
    await listed(page).getByRole("button").click();
    await context.setOffline(true);
    await words(page).pressSequentially(" then this");
    await expect(pad(page).getByRole("status")).toHaveText("Not saved");
    await back(page);
    // Still unreachable: Try again says so and the note stays open with its words.
    await pad(page).getByRole("button", { name: "Try again" }).click();
    await expect(pad(page).getByRole("alert")).toContainText("This note is not saved yet, so it stays open.");
    await expect(words(page)).toHaveText("First words and more then this");
    await offline(context, page, false);
    await saved(page);
    expect(stored(email)).toMatchObject([{ body: "First words and more then this" }]);
    await context.setOffline(true);
    await words(page).pressSequentially(" DROP");
    await expect(pad(page).getByRole("status")).toHaveText("Not saved");
    await back(page);
    await pad(page).getByRole("button", { name: "Leave without saving" }).click();
    await expect(listed(page)).toHaveText([/First words and more then this/]);
    await expect(listed(page)).not.toContainText(["DROP"]);
    await context.setOffline(false);
    await page.reload();
    expect(stored(email)).toMatchObject([{ body: "First words and more then this" }]);
  });

  test("words typed just before a reload, a new address or closing the tab are saved, once", async ({ page, context }) => {
    const email = await signInNewAccount(page, "pad-unload");
    await page.goto("/board");
    await write(page, "Start");
    await words(page).pressSequentially(" then reload");
    await page.reload();
    await expect.poll(() => stored(email).map((n) => n.body)).toEqual(["Start then reload"]);

    // A brand-new note that has never been saved, then a typed address.
    await pad(page).getByRole("button", { name: "New note" }).click();
    await words(page).pressSequentially("Brand new");
    await page.goto("/sign-in");
    await expect.poll(() => stored(email).map((n) => n.body)).toEqual(["Start then reload", "Brand new"]);

    // Closing the tab.
    const tab = await context.newPage();
    await tab.goto("/board");
    await listed(tab).filter({ hasText: "Brand new" }).getByRole("button").click();
    await words(tab).pressSequentially(" and closed");
    await tab.close({ runBeforeUnload: false });
    await expect.poll(() => stored(email).map((n) => n.body)).toEqual(["Start then reload", "Brand new and closed"]);
  });

  test("a second tab holding an old copy does not overwrite newer words: it warns and keeps both", async ({ page, context }) => {
    const email = await signInNewAccount(page, "pad-two-tabs");
    await page.goto("/board");
    await pad(page).getByRole("button", { name: "New note" }).click();
    await pad(page).getByRole("textbox", { name: "Title" }).fill("Launch list");
    await words(page).fill("Line one");
    await saved(page);
    const second = await context.newPage();
    await second.goto("/board");
    await listed(second).getByRole("button").click();
    await expect(words(second)).toHaveText("Line one");

    // Tab one adds two lines. Tab two still shows the old words and types into them.
    await words(page).press("End");
    await words(page).pressSequentially(" plus two more lines from tab one");
    await saved(page);
    await words(second).press("End");
    await words(second).pressSequentially(" X");
    await expect(pad(second).getByRole("alert")).toHaveText(
      "This note was changed somewhere else while it was open here. Nothing was overwritten: what you typed here is saved as a separate note, and the other version is still in your list.",
    );
    await expect.poll(() => stored(email).map((n) => [n.title, n.body])).toEqual([
      ["Launch list", "Line one plus two more lines from tab one"],
      ["Launch list (copy)", "Line one X"],
    ]);
    // Tab two is now on the copy, and goes on saving into it.
    await expect(pad(second).getByRole("textbox", { name: "Title" })).toHaveValue("Launch list (copy)");
    await words(second).pressSequentially("Y");
    await saved(second);
    expect(stored(email).map((n) => n.body)).toEqual(["Line one plus two more lines from tab one", "Line one XY"]);
    await back(second);
    await expect(listed(second)).toHaveCount(2);
  });

  test("coming back to a tab brings in notes and words changed in another one", async ({ page, context }) => {
    await signInNewAccount(page, "pad-tab-shown");
    await page.goto("/board");
    await write(page, "Shared note");
    const second = await context.newPage();
    await second.goto("/board");
    await listed(second).getByRole("button").click();
    await words(page).press("End");
    await words(page).pressSequentially(" with more");
    await saved(page);
    await back(page);
    await write(page, "Made in tab one");
    // Tab two is looked at again.
    await second.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(words(second)).toHaveText("Shared note with more");
    await back(second);
    await expect(listed(second)).toHaveText([/Made in tab one/, /Shared note with more/]);
  });

  test("the save a closing page sends is refused when it comes from another site", async ({ page }) => {
    await signInNewAccount(page, "pad-forged");
    const forged = await page.request.post("/notes/save", { headers: { origin: "https://elsewhere.example", "sec-fetch-site": "cross-site" }, data: { id: null, title: "", body: "Forged", project: "", kind: "" } });
    expect(forged.status()).toBe(403);
  });
});

test.describe("phone controls and the bold shortcut", () => {
  test("on a phone every control in an open note is at least 44 pixels tall", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInNewAccount(page, "pad-phone-44");
    await page.goto("/inbox");
    await page.getByRole("button", { name: "Note", exact: true }).click();
    await write(page, "Tall enough to tap");
    const controls = pad(page).locator(".pad-editor").locator("button:visible, select:visible, input:visible, summary:visible");
    const sizes = await controls.evaluateAll((els) => els.map((el) => ({ name: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? el.tagName, height: Math.round(el.getBoundingClientRect().height) })));
    expect(sizes.length).toBeGreaterThanOrEqual(10);
    expect(sizes.filter((s) => s.height < 44)).toEqual([]);
  });

  test("the bold shortcut is handled by HQ itself, not left to the browser", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-shortcut");
    await page.goto("/board");
    await pad(page).getByRole("button", { name: "New note" }).click();
    await words(page).click();
    await page.keyboard.type("Make this bold");
    for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
    // A key event the browser does not act on by itself, as in the engine where the shortcut did nothing.
    const handled = await words(page).evaluate((el) => {
      const mac = /Mac|iPhone|iPad/.test(navigator.platform);
      return !el.dispatchEvent(new KeyboardEvent("keydown", { key: "b", metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true }));
    });
    expect(handled).toBe(true);
    await expect(words(page).locator("b, strong")).toHaveText("bold");
    await saved(page);
    expect(stored(email)).toMatchObject([{ body: "Make this **bold**" }]);
  });
});

// Findings 1 and 4 of the recheck of 03ff871.
test.describe("after a reload, and a note deleted elsewhere", () => {
  test("a reload straight after typing shows the last words, and typing again stays in the one note", async ({ page }) => {
    const email = await signInNewAccount(page, "pad-reload-shows");
    await page.goto("/board");
    await write(page, "Base words");
    let expected = "Base words";
    for (const more of [" w1", " w2", " w3"]) {
      await words(page).press("End");
      await words(page).pressSequentially(more);
      await page.reload();
      expected += more;
      // The list catches up by itself, and the opened note has the words.
      await expect(listed(page).locator(".pad-note-title")).toHaveText([expected]);
      await listed(page).getByRole("button").click();
      await expect(words(page)).toHaveText(expected);
    }
    await words(page).press("End");
    await words(page).pressSequentially(" end");
    await saved(page);
    await expect(pad(page).getByRole("alert")).toHaveCount(0);
    expect(stored(email).map((n) => [n.title, n.body])).toEqual([[null, "Base words w1 w2 w3 end"]]);
  });

  test("opening a note shows its newest words even when this tab's list is old", async ({ page, context }) => {
    const email = await signInNewAccount(page, "pad-open-fresh");
    await page.goto("/board");
    await write(page, "Old words");
    const second = await context.newPage();
    await second.goto("/board");
    await expect(listed(second)).toHaveText([/Old words/]);
    // Let the second tab's own catch-up after loading pass, then change the note in the first.
    await second.waitForTimeout(6500);
    await words(page).press("End");
    await words(page).pressSequentially(" made newer");
    await saved(page);
    await listed(second).getByRole("button").click();
    await expect(words(second)).toHaveText("Old words made newer");
    await words(second).press("End");
    await words(second).pressSequentially("!");
    await saved(second);
    expect(stored(email).map((n) => n.body)).toEqual(["Old words made newer!"]);
  });

  test("when the open note was deleted in another tab, the words can be saved as a new note", async ({ page, context }) => {
    const email = await signInNewAccount(page, "pad-deleted-elsewhere");
    await page.goto("/board");
    await write(page, "Keep me");
    const second = await context.newPage();
    await second.goto("/board");
    await listed(second).getByRole("button").click();
    await expect(words(second)).toHaveText("Keep me");
    await pad(page).locator("summary", { hasText: "Delete" }).click();
    await pad(page).getByRole("button", { name: "Delete note" }).click();
    await expect.poll(() => stored(email)).toEqual([]);

    await words(second).press("End");
    await words(second).pressSequentially(" please");
    await expect(pad(second).getByRole("alert")).toContainText("That note doesn't exist any more. It was deleted somewhere else. Your words are still here.");
    await expect(words(second)).toHaveText("Keep me please");
    await pad(second).getByRole("button", { name: "Save as a new note" }).click();
    await saved(second);
    await expect(pad(second).getByRole("alert")).toHaveCount(0);
    expect(stored(email).map((n) => n.body)).toEqual(["Keep me please"]);
    // It is an ordinary note from here on.
    await words(second).pressSequentially("!");
    await saved(second);
    expect(stored(email).map((n) => n.body)).toEqual(["Keep me please!"]);
    await back(second);
    await expect(listed(second)).toHaveText([/Keep me please!/]);
  });
});
