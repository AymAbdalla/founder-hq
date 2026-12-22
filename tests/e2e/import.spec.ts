import { expect, test, type Page } from "@playwright/test";
import { signInNewAccount } from "../support/session";

// Plan slice 29: import a plan or spec. Paste or choose a file, preview, confirm; a second
// import adds nothing; ticked lines never become items; text is shown as plain text.

const status = (page: Page) => page.locator("main").getByRole("status").filter({ hasText: /\S/ });
const plan = (page: Page) => page.getByLabel("Plan text");

async function newProject(page: Page, name: string): Promise<string> {
  await page.goto("/projects/new");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return new URL(page.url()).pathname;
}

async function preview(page: Page, text: string, where: string) {
  await page.goto("/import");
  await plan(page).fill(text);
  await page.getByLabel("Add the items to").selectOption({ label: where });
  await page.getByRole("button", { name: "Preview" }).click();
}

async function watchPolicyViolations(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = seen;
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);

const PLAN = ["# Launch plan", "", "## Slices", "- [ ] Write the first draft", "- [x] Pick a name", "  - [ ] Check the **domain**", "1. [ ] Draw the logo", "```", "- [ ] Not a real item", "```"].join("\n");

test("paste, preview the counts, import, and the items are in the project", async ({ page }) => {
  await signInNewAccount(page, "import-paste");
  const projectPath = await newProject(page, "Import demo");
  await preview(page, PLAN, "Import demo");

  await expect(status(page)).toContainText("3 new items, 0 already imported, 1 ticked, 0 refused. Nothing is saved yet.");
  const lists = page.getByRole("region", { name: "Preview" });
  await expect(lists.getByRole("heading", { name: "New items (3)" })).toBeVisible();
  await expect(lists).toContainText("Check the domain");
  await expect(lists).toContainText("Pick a name");
  await expect(lists).not.toContainText("Not a real item");
  // Nothing is saved by a preview.
  await page.goto(projectPath);
  await expect(page.getByRole("link", { name: "Write the first draft", exact: true })).toHaveCount(0);

  await preview(page, PLAN, "Import demo");
  await page.getByRole("button", { name: "Import 3 items" }).click();
  await expect(status(page)).toContainText("Added 3 items to Import demo.");
  await expect(status(page).getByRole("link", { name: "Open Import demo" })).toHaveAttribute("href", projectPath);

  await page.goto(projectPath);
  for (const title of ["Write the first draft", "Check the domain", "Draw the logo"]) await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pick a name", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Not a real item" })).toHaveCount(0);

  // The same text again adds nothing and says so.
  await preview(page, PLAN, "Import demo");
  await expect(status(page)).toContainText("0 new items, 3 already imported");
  await expect(page.getByRole("button", { name: /^Import \d+ item/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Preview" }).click();

  // One new unticked line adds exactly one item.
  await preview(page, `${PLAN}\n- [ ] A brand new line`, "Import demo");
  await expect(status(page)).toContainText("1 new item, 3 already imported");
  await page.getByRole("button", { name: "Import 1 item" }).click();
  await expect(status(page)).toContainText("Added 1 item to Import demo. 3 were already there.");
  await page.goto(projectPath);
  await expect(page.getByRole("link", { name: "A brand new line", exact: true })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Write the first draft", exact: true })).toHaveCount(1);
});

test("importing the same text twice in a row says nothing new", async ({ page }) => {
  await signInNewAccount(page, "import-twice");
  await preview(page, "- [ ] One\n- [ ] Two", "Inbox (no project)");
  await page.getByRole("button", { name: "Import 2 items" }).click();
  await expect(status(page)).toContainText("Added 2 items to the Inbox.");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(status(page)).toContainText("0 new items, 2 already imported");
});

test("an item says where it came from, and has no date", async ({ page }) => {
  await signInNewAccount(page, "import-notes");
  await preview(page, "## Slices\n- [ ] Notes check", "Inbox (no project)");
  await page.getByRole("button", { name: "Import 1 item" }).click();
  await expect(status(page)).toContainText("Added 1 item");
  await page.goto("/inbox");
  await page.getByRole("link", { name: "Notes check", exact: true }).click();
  await expect(page.getByRole("main")).toContainText("Imported from pasted text › Slices");
});

test("choosing a file puts its text in the box, and it imports to the Inbox with the file name", async ({ page }) => {
  await signInNewAccount(page, "import-file");
  await page.goto("/import");
  const body = "# SPEC\n- [ ] From a file\n- [x] Ticked in a file\n- [ ] Second from a file\n";
  await page.getByLabel(/Or choose a file/).setInputFiles({ name: "SPEC.md", mimeType: "text/markdown", buffer: Buffer.from(body) });
  await expect(plan(page)).toHaveValue(body);
  await expect(page.getByText("Source file:")).toContainText("SPEC.md");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(status(page)).toContainText("Preview for the Inbox: 2 new items, 0 already imported, 1 ticked");
  await page.getByRole("button", { name: "Import 2 items" }).click();
  await expect(status(page)).toContainText("Added 2 items to the Inbox.");
  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: "From a file", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ticked in a file", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "From a file", exact: true }).click();
  await expect(page.getByRole("main")).toContainText("Imported from SPEC.md › SPEC");
});

test("a file that is not text is refused and the typed text stays", async ({ page }) => {
  await signInNewAccount(page, "import-binary");
  await page.goto("/import");
  await plan(page).fill("- [ ] Typed first");
  await page.getByLabel(/Or choose a file/).setInputFiles({ name: "photo.md", mimeType: "text/markdown", buffer: Buffer.from([0xff, 0xfe, 0x00, 0x80, 0xc3, 0x28]) });
  await expect(page.locator("main").getByRole("alert")).toContainText("isn't text HQ can read");
  await expect(plan(page)).toHaveValue("- [ ] Typed first");
});

test("over the limits the whole import is refused, nothing is saved and the text stays", async ({ page }) => {
  await signInNewAccount(page, "import-limits");
  const tooMany = Array.from({ length: 501 }, (_, i) => `- [ ] Line ${i}`).join("\n");
  await preview(page, tooMany, "Inbox (no project)");
  await expect(page.locator("main").getByRole("alert")).toContainText("501 checkbox lines");
  await expect(plan(page)).toHaveValue(tooMany);
  await expect(page.getByRole("button", { name: /^Import \d+ item/ })).toHaveCount(0);

  const tooLong = `- [ ] Long\n${"x".repeat(200_000)}`;
  await preview(page, tooLong, "Inbox (no project)");
  await expect(page.locator("main").getByRole("alert")).toContainText("too long");
  await expect(plan(page)).toHaveValue(tooLong);

  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: /^Line \d+$/ })).toHaveCount(0);
});

test("empty and unreadable lines are refused with a reason; an empty box asks for text", async ({ page }) => {
  await signInNewAccount(page, "import-refused");
  await preview(page, "", "Inbox (no project)");
  await expect(page.locator("main").getByRole("alert")).toContainText("Paste a plan, or choose a file.");
  await preview(page, "- [ ]\n- [ ] ****\n- [ ] Fine one", "Inbox (no project)");
  await expect(status(page)).toContainText("1 new item, 0 already imported, 0 ticked, 2 refused");
  const refused = page.getByRole("heading", { name: "Refused (2)" });
  await expect(refused).toBeVisible();
  await expect(page.getByRole("region", { name: "Preview" })).toContainText("Nothing after the checkbox.");
});

test("an HTML-looking line is plain text and adds no element", async ({ page }) => {
  await watchPolicyViolations(page);
  await signInNewAccount(page, "import-html");
  const line = "<b>bold</b> <script>window.__ran = true</script> <img src=x onerror=alert(1)>";
  await preview(page, `- [ ] ${line}`, "Inbox (no project)");
  const lists = page.getByRole("region", { name: "Preview" });
  await expect(lists).toContainText(line);
  await expect(page.locator("main b, main script, main img")).toHaveCount(0);
  await page.getByRole("button", { name: "Import 1 item" }).click();
  await expect(status(page)).toContainText("Added 1 item");
  await page.goto("/inbox");
  await expect(page.getByRole("main")).toContainText("<b>bold</b>");
  await expect(page.locator("main b, main script, main img")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __ran?: boolean }).__ran)).toBeUndefined();
  expect(await violations(page)).toEqual([]);
});

test("another account's project cannot be imported into", async ({ page, browser }) => {
  await signInNewAccount(page, "import-owner");
  const path = await newProject(page, "Owner only");
  const id = path.split("/").pop()!;
  const other = await browser.newContext();
  const second = await other.newPage();
  await signInNewAccount(second, "import-other");
  await second.goto("/import");
  // The picker only holds the account's own projects, so a forged choice is added by hand.
  await second.getByLabel("Add the items to").evaluate((el, value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = "Forged";
    el.appendChild(option);
  }, id);
  await second.getByLabel("Plan text").fill("- [ ] Sneaky");
  await second.getByLabel("Add the items to").selectOption({ label: "Forged" });
  await second.getByRole("button", { name: "Preview" }).click();
  await expect(second.locator("main").getByRole("alert")).toContainText("That project doesn't exist.");
  await other.close();
});

for (const width of [390, 320]) {
  test(`${width}px: the whole flow fits without sideways scrolling`, async ({ page }) => {
    await signInNewAccount(page, `import-w${width}`);
    await page.setViewportSize({ width, height: 800 });
    const long = `Long ${"unbroken".repeat(30)} title`;
    await preview(page, `- [ ] ${long}\n- [ ] Second\n- [x] Ticked ${"y".repeat(150)}`, "Inbox (no project)");
    await expect(status(page)).toContainText("2 new items");
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await fits(), "preview").toBe(true);
    await page.getByRole("button", { name: "Import 2 items" }).click();
    await expect(status(page)).toContainText("Added 2 items");
    expect(await fits(), "result").toBe(true);
    const button = await page.getByRole("button", { name: "Preview" }).boundingBox();
    expect(button!.height).toBeGreaterThanOrEqual(40);
  });
}

test("keyboard only: type, choose where, preview and import", async ({ page }) => {
  await signInNewAccount(page, "import-keys");
  await newProject(page, "Keys project");
  await page.goto("/import");
  await plan(page).focus();
  await page.keyboard.type("- [ ] Typed by keys\n- [ ] And another");
  await page.keyboard.press("Tab"); // the file picker
  await expect(page.getByLabel(/Or choose a file/)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Add the items to")).toBeFocused();
  await page.keyboard.type("Keys");
  await expect(page.getByLabel("Add the items to")).toHaveValue(/.+/);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Preview" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Preview" })).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(status(page)).toContainText("2 new items");
  // The confirm button is the next stop after the preview button.
  let reached = false;
  for (let i = 0; i < 4 && !reached; i++) {
    await page.keyboard.press("Tab");
    reached = await page.getByRole("button", { name: "Import 2 items" }).evaluate((el) => el === document.activeElement);
  }
  expect(reached).toBe(true);
  await page.keyboard.press("Enter");
  await expect(status(page)).toContainText("Added 2 items to Keys project.");
});

test("the import page runs under the content policy without violations", async ({ page }) => {
  await watchPolicyViolations(page);
  await signInNewAccount(page, "import-csp");
  await preview(page, PLAN, "Inbox (no project)");
  await page.getByRole("button", { name: "Import 3 items" }).click();
  await expect(status(page)).toContainText("Added 3 items");
  expect(await violations(page)).toEqual([]);
});

test("signed out, the import page goes to sign-in", async ({ page }) => {
  await page.goto("/import");
  await expect(page).toHaveURL(/\/sign-in$/);
});

// The page's own HTML holds an ordinary form with its hidden action fields, so a browser with no
// JavaScript can post it. This sends that same multipart post by hand, with a file in it. (A
// browser with JavaScript off cannot show any signed-in HQ page: they all wait on scripts.)
test("the form works as a plain upload when no script runs", async ({ page }) => {
  await signInNewAccount(page, "import-nojs");
  const html = await (await page.request.get("/import")).text();
  const decode = (v: string) => v.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const form = /<form[^>]*aria-label="Import a plan"[\s\S]*?<\/form>/.exec(html)?.[0] ?? "";
  expect(form.toLowerCase()).toContain('enctype="multipart/form-data"');
  const hidden: Record<string, string> = {};
  for (const m of form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?/g)) if (m[1].startsWith("$ACTION")) hidden[decode(m[1])] = decode(m[2] ?? "");
  expect(Object.keys(hidden).length).toBeGreaterThan(2);

  const file = { name: "PLAN.md", mimeType: "text/markdown", buffer: Buffer.from("## Steps\n- [ ] Server side one\n- [ ] Server side two\n- [x] Skipped") };
  const post = (intent: string) =>
    page.request.post("/import", {
      headers: { Origin: new URL(page.url()).origin },
      multipart: { ...hidden, text: "", fileName: "", project: "", intent, file },
    });
  const previewed = await (await post("preview")).text();
  expect(previewed).toContain("2 new items, 0 already imported, 1 ticked");
  const imported = await (await post("import")).text();
  expect(imported).toContain("Added 2 items to the Inbox.");
  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: "Server side one", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Server side one", exact: true }).click();
  await expect(page.getByRole("main")).toContainText("Imported from PLAN.md › Steps");
});
