import { expect, test, type Page, type Request } from "@playwright/test";
import { codeFrom, latestEmailTo, testEmail } from "../support/mail";
import { signInNewAccount } from "../support/session";
import { openProjectMore } from "../support/project-page";

// Plan slice 22 (docs/plans/item-priority-and-speed.md): a tapped tab answers at once, a tab
// you just left is remembered for 30 seconds, and every save clears what is remembered.

const TABS = [
  { name: "Today", path: "/" },
  { name: "Inbox", path: "/inbox" },
  { name: "Projects", path: "/projects" },
  { name: "Plans", path: "/plans" },
  { name: "Everything", path: "/everything" },
];

const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true });
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const addBox = (page: Page) => page.getByRole("form", { name: "Add an item" });
const loading = (page: Page) => page.getByRole("status").filter({ hasText: "Loading" });

// Next.js asks for a page's content with this header; preloads carry a second one.
const isPageRequest = (r: Request) => r.method() === "GET" && r.headers()["rsc"] === "1" && !r.headers()["next-router-prefetch"];
const isPreload = (r: Request) => r.method() === "GET" && Boolean(r.headers()["next-router-prefetch"]);
const pathOf = (r: Request) => new URL(r.url()).pathname;

async function addItem(page: Page, item: { title: string; project?: string }) {
  const box = addBox(page);
  await box.getByLabel("New item").fill(item.title);
  if (item.project) await box.getByLabel("Project").selectOption({ label: item.project });
  await box.getByRole("button", { name: "Add" }).click();
  await expect(box.getByRole("status")).toContainText(`Added “${item.title}”`);
}

async function newProject(page: Page, name: string) {
  await page.goto("/projects/new");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(title(page, name)).toBeVisible();
}

// Clicks a tab and waits for its real content, not its loading screen.
async function open(page: Page, name: string) {
  await tab(page, name).click();
  await expect(title(page, name)).toBeVisible();
  await expect(loading(page)).toHaveCount(0);
}

// Today is cards now (plan slice 33). Items with no project are on the "No project" card: this
// opens the Today tab, then that card's page, with its "No date" group open.
async function openNoProjectCard(page: Page) {
  await open(page, "Today");
  await page.getByRole("link", { name: /^No project:/ }).click();
  await expect(title(page, "No project")).toBeVisible();
  const fold = page.locator("details.tc-fold", { hasText: "No date" });
  if ((await fold.count()) > 0) await fold.locator("summary").click();
}

async function visitEveryTab(page: Page) {
  for (const t of TABS) await open(page, t.name);
}

test("a tapped tab shows its title and a loading screen before the server answers", async ({ page }) => {
  await signInNewAccount(page, "tabs-instant");
  await page.goto("/notifications");
  await page.waitForLoadState("networkidle");
  // The server's answer is held back; only the preloaded part can show before it.
  await page.route("**/*", async (route) => {
    if (isPageRequest(route.request())) await new Promise((r) => setTimeout(r, 2000));
    await route.continue().catch(() => {});
  });
  for (const t of TABS) {
    await tab(page, t.name).click();
    await expect(loading(page), `${t.name} loading screen`).toBeVisible({ timeout: 1000 });
    // On a new account Today turns into the welcome screen once loaded.
    await expect(title(page, t.name), `${t.name} title`).toBeVisible({ timeout: 200 });
    await expect(loading(page), `${t.name} content`).toHaveCount(0, { timeout: 5000 });
  }
});

test("going back to a tab within 30 seconds asks the server nothing; after 30 seconds it asks again", async ({ page }) => {
  await signInNewAccount(page, "tabs-remember");
  await page.clock.install();
  await page.goto("/inbox");
  await addItem(page, { title: "Find the spare key" });
  await visitEveryTab(page);

  const asked: string[] = [];
  page.on("request", (r) => isPageRequest(r) && asked.push(pathOf(r)));
  await open(page, "Inbox");
  await expect(page.getByRole("link", { name: "Find the spare key" })).toBeVisible();
  await open(page, "Projects");
  await open(page, "Today");
  expect(asked).toEqual([]);

  await page.clock.fastForward(31_000);
  await open(page, "Inbox");
  expect(asked).toEqual(["/inbox"]);
});

test("only the main menu is loaded ahead, not every link on the page", async ({ page }) => {
  await signInNewAccount(page, "tabs-preload");
  await newProject(page, "Weekend Hauling");
  await page.goto("/inbox");
  for (const t of ["One", "Two", "Three"]) await addItem(page, { title: t });
  const ahead = new Set<string>();
  page.on("request", (r) => isPreload(r) && ahead.add(pathOf(r)));
  await page.goto("/everything");
  await page.getByRole("link", { name: "Two" }).hover();
  await page.waitForLoadState("networkidle");
  // The main menu is loaded ahead: the five tabs, plus Board, Calendar, Daily, Achievements, the
  // scratch pad and Stats, which sit in the menu on a computer and are reached another way on a
  // phone. Today also links to Stats.
  const menu = [...TABS.map((t) => t.path), "/board", "/calendar", "/daily", "/achievements", "/notes", "/stats"];
  expect([...ahead].filter((p) => !menu.includes(p))).toEqual([]);
  expect(ahead.size, "some tabs are loaded ahead").toBeGreaterThan(0);
});

test("saves on an item's own page show on every remembered tab", async ({ page }) => {
  await signInNewAccount(page, "tabs-item-saves");
  await page.goto("/inbox");
  await addItem(page, { title: "Book the van" });
  await addItem(page, { title: "Buy boxes" });
  const van = page.getByRole("link", { name: "Book the van" });

  // Waiting on: leaves Today, and comes back when removed.
  await visitEveryTab(page);
  await van.click();
  await page.getByLabel("Item to wait on").selectOption({ label: "Buy boxes" });
  await page.locator(".wait-add").getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("button", { name: "Stop waiting on Buy boxes" })).toBeVisible();
  await openNoProjectCard(page);
  await expect(page.getByRole("link", { name: "Buy boxes" })).toBeVisible();
  await expect(van).toHaveCount(0);
  await open(page, "Inbox");
  await van.click();
  await page.getByRole("button", { name: "Stop waiting on Buy boxes" }).click();
  await expect(page.getByText("Not waiting on anything.")).toBeVisible();
  await openNoProjectCard(page);
  await expect(van).toBeVisible();

  // Mark done.
  await visitEveryTab(page);
  await van.click();
  await page.getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible();
  await open(page, "Today");
  await page.locator("details.tc-done summary").click();
  await expect(page.locator("details.tc-done").getByRole("link", { name: "Book the van" })).toBeVisible();
  await open(page, "Inbox");
  await expect(van).toHaveCount(0);

  // Delete.
  await visitEveryTab(page);
  await page.getByRole("link", { name: "Buy boxes" }).click();
  await page.getByRole("link", { name: "Delete" }).click();
  await page.getByRole("button", { name: /Delete/ }).click();
  await expect(title(page, "Inbox")).toBeVisible();
  for (const name of ["Inbox", "Today", "Everything"]) {
    await open(page, name);
    await expect(page.getByRole("link", { name: "Buy boxes" }), name).toHaveCount(0);
    // On Today the cards must not mention it either.
    if (name === "Today") await expect(page.getByRole("main")).not.toContainText("Buy boxes");
  }
});

test("project saves show on every remembered tab and in the side menu", async ({ page }) => {
  await signInNewAccount(page, "tabs-project-saves");
  await page.goto("/inbox");
  await addItem(page, { title: "Sort the receipts" });
  const list = page.getByRole("region", { name: "Projects" });
  const side = page.getByRole("navigation", { name: "Your projects" });

  // Create, reached and left without a full page load.
  await visitEveryTab(page);
  await open(page, "Projects");
  await page.getByRole("link", { name: "New project" }).click();
  await page.getByLabel("Name").fill("Weekend Hauling");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(title(page, "Weekend Hauling")).toBeVisible();
  await expect(side.getByRole("link", { name: "Weekend Hauling" })).toBeVisible();
  await open(page, "Projects");
  await expect(list.getByRole("link", { name: "Weekend Hauling" })).toBeVisible();

  // Rename.
  await visitEveryTab(page);
  await side.getByRole("link", { name: "Weekend Hauling" }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Name").fill("Hauling Co");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(title(page, "Hauling Co")).toBeVisible();
  await expect(side.getByRole("link", { name: "Hauling Co" })).toBeVisible();
  await open(page, "Projects");
  await expect(list.getByRole("link", { name: "Hauling Co" })).toBeVisible();

  // Archive: leaves the side menu and the active list.
  await visitEveryTab(page);
  await side.getByRole("link", { name: "Hauling Co" }).click();
  await openProjectMore(page);
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible();
  await expect(side.getByRole("link", { name: "Hauling Co" })).toHaveCount(0);
  await open(page, "Projects");
  await expect(list.getByRole("link", { name: "Hauling Co" })).toHaveCount(0);

  // Delete.
  await page.getByRole("link", { name: /Archived/ }).click();
  await list.getByRole("link", { name: "Hauling Co" }).click();
  await openProjectMore(page);
  await page.getByRole("link", { name: "Delete" }).click();
  await page.getByRole("button", { name: /Delete/ }).click();
  await expect(title(page, "Projects")).toBeVisible();
  await expect(page.getByText("No projects yet.")).toBeVisible();
});

test("saves made from a list show on every remembered tab", async ({ page }) => {
  await signInNewAccount(page, "tabs-list-saves");
  await newProject(page, "Weekend Hauling");
  await page.goto("/inbox");
  await addItem(page, { title: "Old one" });
  await addItem(page, { title: "Rising one" });
  await visitEveryTab(page);

  const titles = () => page.locator("details.tc-fold", { hasText: "No date" }).locator("a.title").allTextContents();
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  await page.getByRole("combobox", { name: "Priority: Rising one" }).selectOption({ label: "High" });
  await saved;
  await openNoProjectCard(page);
  expect(await titles()).toEqual(["Rising one", "Old one"]);

  await open(page, "Inbox");
  await page.getByRole("combobox", { name: "Move “Old one” to" }).selectOption({ label: "Weekend Hauling" });
  await page.getByRole("button", { name: "Move “Old one”" }).click();
  await expect(page.getByRole("link", { name: "Old one" })).toHaveCount(0);
  await open(page, "Today");
  await expect(page.getByRole("link", { name: /^Weekend Hauling:/ })).toContainText("Old one");
});

// One case for each remaining kind of save (plan, Verification: "one browser test per kind of
// save"). Each visits every tab first, so an old copy of it is remembered, then saves and
// taps through the tabs without a reload.
const link = (page: Page, name: string) => page.getByRole("main").getByRole("link", { name, exact: true });

test("adding an item shows on every remembered tab", async ({ page }) => {
  await signInNewAccount(page, "tabs-add");
  await page.goto("/inbox");
  await addItem(page, { title: "Already here" });
  await visitEveryTab(page);
  await open(page, "Inbox");
  await addItem(page, { title: "Just added" });
  for (const name of ["Today", "Everything", "Inbox"]) {
    if (name === "Today") await openNoProjectCard(page);
    else await open(page, name);
    await expect(link(page, "Just added"), name).toBeVisible();
  }
});

test("ticking an item in a list shows on every remembered tab", async ({ page }) => {
  await signInNewAccount(page, "tabs-tick");
  await page.goto("/inbox");
  await addItem(page, { title: "Tick me" });
  await visitEveryTab(page);
  await open(page, "Inbox");
  await page.getByRole("checkbox", { name: "Done: Tick me" }).click();
  await expect(link(page, "Tick me")).toHaveCount(0);
  await open(page, "Today");
  await page.locator("details.tc-done summary").click();
  await expect(page.locator("details.tc-done").getByRole("link", { name: "Tick me" })).toBeVisible();
  await open(page, "Everything");
  await expect(page.getByRole("checkbox", { name: "Done: Tick me" })).toBeChecked();
});

test("saving an item's edit form shows on every remembered tab", async ({ page }) => {
  await signInNewAccount(page, "tabs-edit");
  await page.goto("/inbox");
  await addItem(page, { title: "Old name" });
  await visitEveryTab(page);
  await link(page, "Old name").click();
  const form = page.getByRole("form", { name: "Edit item" });
  await form.getByLabel("Title").fill("New name");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByRole("status")).toHaveText("Saved.");
  for (const name of ["Inbox", "Today", "Everything"]) {
    if (name === "Today") await openNoProjectCard(page);
    else await open(page, name);
    await expect(link(page, "New name"), name).toBeVisible();
    await expect(link(page, "Old name"), name).toHaveCount(0);
  }
});

test("reopening an item shows on every remembered tab", async ({ page }) => {
  await signInNewAccount(page, "tabs-reopen");
  await page.goto("/inbox");
  await addItem(page, { title: "Not finished after all" });
  await page.getByRole("checkbox", { name: "Done: Not finished after all" }).click();
  await expect(link(page, "Not finished after all")).toHaveCount(0);
  await visitEveryTab(page);
  await link(page, "Not finished after all").click();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByRole("button", { name: "Mark done" })).toBeVisible();
  await open(page, "Inbox");
  await expect(link(page, "Not finished after all")).toBeVisible();
  await openNoProjectCard(page);
  await expect(link(page, "Not finished after all")).toBeVisible();
});

test("a project made in the add box shows on the remembered Projects tab and in the side menu", async ({ page }) => {
  await signInNewAccount(page, "tabs-add-project");
  await page.goto("/inbox");
  await addItem(page, { title: "Something" });
  await visitEveryTab(page);
  await open(page, "Inbox");
  const box = addBox(page);
  await box.getByLabel("New item").fill("Buy a second trailer");
  await box.getByRole("combobox", { name: "Project" }).selectOption({ label: "New project…" });
  await box.getByLabel("New project name").fill("Weekend Hauling");
  await box.getByRole("button", { name: "Add" }).click();
  await expect(box.getByRole("status")).toContainText("to Weekend Hauling");
  await expect(page.getByRole("navigation", { name: "Your projects" }).getByRole("link", { name: "Weekend Hauling" })).toBeVisible();
  await open(page, "Projects");
  const card = page.getByRole("region", { name: "Projects" }).getByRole("link", { name: /^Weekend Hauling:/ });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Buy a second trailer");
});

test("deleting a project shows on every remembered tab and in the side menu", async ({ page }) => {
  await signInNewAccount(page, "tabs-delete-project");
  await newProject(page, "Weekend Hauling");
  await addItem(page, { title: "Orphaned to-do" });
  await visitEveryTab(page);
  const side = page.getByRole("navigation", { name: "Your projects" });
  await side.getByRole("link", { name: "Weekend Hauling" }).click();
  await openProjectMore(page);
  await page.getByRole("link", { name: "Delete" }).click();
  await page.getByRole("button", { name: /Delete/ }).click();
  await expect(title(page, "Projects")).toBeVisible();
  await expect(page.getByText("No projects yet.")).toBeVisible();
  await expect(side).toHaveCount(0);
  await open(page, "Inbox");
  await expect(link(page, "Orphaned to-do")).toBeVisible();
  await openNoProjectCard(page);
  await expect(link(page, "Orphaned to-do")).toBeVisible();
  await expect(link(page, "Weekend Hauling")).toHaveCount(0);
});

// Security: remembered tabs must never outlive the sign-in they were loaded under.
test("after signing out, the next person on the same browser sees none of the last person's items", async ({ page }) => {
  await signInNewAccount(page, "tabs-person-a");
  await page.goto("/inbox");
  await addItem(page, { title: "Person A private note" });
  await visitEveryTab(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  // Person B signs in without any full page load, so anything still remembered would show.
  const email = testEmail("tabs-person-b");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  await page.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(title(page, "Welcome to Founder HQ")).toBeVisible();

  const secret = page.getByText("Person A private note");
  await expect(secret).toHaveCount(0);
  for (const name of ["Inbox", "Projects", "Plans", "Everything"]) {
    await open(page, name);
    await expect(secret, name).toHaveCount(0);
  }
  for (let i = 0; i < 9; i++) {
    await page.goBack().catch(() => {});
    await page.waitForTimeout(150);
    await expect(secret, `Back ${i + 1}`).toHaveCount(0);
  }
});

// Makes the browser's sign-in look one hour old: the short-lived pass has run out, and only
// the renewal key can get a new one. The cookie is Supabase's session as base64 JSON, in parts.
async function expireSignIn(page: Page) {
  const context = page.context();
  const parts = (await context.cookies()).filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const session = JSON.parse(Buffer.from(parts.map((c) => c.value).join("").replace(/^base64-/, ""), "base64url").toString());
  session.expires_at = Math.floor(Date.now() / 1000) - 60;
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const size = Math.ceil(value.length / parts.length);
  await context.addCookies(parts.map((c, i) => ({ ...c, value: value.slice(i * size, (i + 1) * size) })));
}

// Security: loading tabs ahead skips the step that renews a sign-in (src/proxy.ts). If it used
// up the renewal key without saving the new one, the next click would sign the person out.
test("loading tabs ahead with an expired sign-in does not sign the person out", async ({ page }) => {
  test.setTimeout(60_000);
  await signInNewAccount(page, "tabs-expired");
  await page.clock.install();
  await page.goto("/notifications");
  await page.waitForLoadState("networkidle");

  // The page sits open for over an hour, then the mouse moves over the tabs.
  await expireSignIn(page);
  await page.clock.fastForward("01:05:00");
  const ahead: string[] = [];
  page.on("response", (r) => isPreload(r.request()) && ahead.push(`${pathOf(r.request())} ${r.status()}`));
  for (const name of ["Inbox", "Projects", "Everything"]) await tab(page, name).hover();
  await expect.poll(() => ahead.length).toBeGreaterThan(0);
  await page.waitForLoadState("networkidle");
  // Past the 10 seconds in which Supabase forgives a renewal key used twice.
  await page.waitForTimeout(12_000);

  await open(page, "Inbox");
  await expect(addBox(page)).toBeVisible();
  await page.reload();
  await expect(title(page, "Inbox")).toBeVisible();
});
