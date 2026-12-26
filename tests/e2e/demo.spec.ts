import { expect, test, type Page } from "@playwright/test";
import { signInNewAccount } from "../support/session";

// Plan slice 31: "Try the demo" opens a throwaway account with invented sample data. It is
// separate from every other account, can be reset, and ends when the visitor signs up or signs
// out. A VoiceOver run is a manual check.
test.use({ timezoneId: "Europe/Berlin" });

const BANNER_TEXT = "Demo — sample data. Nothing here is saved for long: demo accounts are deleted after 24 hours.";
const SAMPLE_PROJECTS = ["Pocket Pantry", "Crumb & Co. pre-orders", "The Thursday Letter"];
const OVERDUE_TITLE = "Fix duplicate items after syncing two phones";
const SAMPLE_COUNT = 25;

const banner = (page: Page) => page.getByRole("note", { name: "Demo account" });
const items = (page: Page) => page.getByRole("region", { name: "Items", exact: true }).getByRole("listitem");

async function startDemo(page: Page) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(banner(page)).toBeVisible();
}

async function watchPolicyViolations(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = seen;
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);

// Every "Done: …" checkbox on Everything with whether it is ticked: the sample, as a person sees it.
async function sampleState(page: Page): Promise<string[]> {
  await page.goto("/everything");
  await expect(items(page).first()).toBeVisible();
  return page.getByRole("region", { name: "Items", exact: true }).getByRole("checkbox").evaluateAll((boxes) =>
    boxes.map((b) => `${b.getAttribute("aria-label")}: ${(b as HTMLInputElement).checked ? "done" : "open"}`).sort(),
  );
}

// The id of the "Reset demo" server action, read from the page. Lets a test send that same
// request from another account, which a button never could.
async function resetActionField(page: Page): Promise<string> {
  // A fresh load, so the form comes from the server's HTML (a page reached by a client-side move has no such field).
  await page.goto("/");
  const name = await banner(page).locator('input[name^="$ACTION_ID"]').first().getAttribute("name");
  expect(name).toBeTruthy();
  return name!;
}

async function addItem(page: Page, title: string) {
  const box = page.getByRole("form", { name: "Add an item" });
  await box.getByLabel("New item").fill(title);
  await box.getByRole("button", { name: "Add" }).click();
  await expect(box.getByRole("status")).toContainText(`Added “${title}”`);
}

test("Try the demo, by keyboard, lands on Today with sample items and the banner", async ({ page }) => {
  await watchPolicyViolations(page);
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { level: 2, name: "Just looking?" })).toBeVisible();

  // Tab until the demo button has focus, then press Enter: no mouse involved.
  const demoButton = page.getByRole("button", { name: "Try the demo" });
  for (let i = 0; i < 20 && !(await demoButton.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(demoButton).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(banner(page)).toContainText(BANNER_TEXT);
  await expect(banner(page).getByRole("button", { name: "Reset demo" })).toBeVisible();
  await expect(banner(page).getByRole("button", { name: "Sign up" })).toBeVisible();
  // Not the first-run screen: the sample is there, and overdue work is shown as overdue.
  await expect(page.getByText("You have no projects or items yet.")).toHaveCount(0);
  // Today shows cards now: the project's card says it has something overdue and names it.
  const pantry = page.getByRole("link", { name: /^Pocket Pantry: \d+ overdue/ });
  await expect(pantry).toContainText("overdue");
  await expect(pantry).toContainText(OVERDUE_TITLE);
  // The done-work grid has finished work to show (7 items were finished over the last weeks).
  await expect(page.getByRole("img", { name: /^7 done in the last year/ })).toBeVisible();
  await pantry.click();
  // A project card opens on Start here (slice 45): the overdue item is there, and says so.
  const start = page.getByRole("region", { name: "Start here", exact: true });
  await expect(start.getByRole("listitem").filter({ hasText: OVERDUE_TITLE })).toContainText("Overdue");
  await expect(start.getByRole("listitem")).not.toHaveCount(0);

  await page.goto("/projects");
  for (const name of SAMPLE_PROJECTS) await expect(page.getByRole("region", { name: "Projects" }).getByText(name)).toBeVisible();
  await page.goto("/inbox");
  await expect(page.getByText("Ask a friend to proofread the sign-up page")).toBeVisible();
  await page.goto("/everything");
  await expect(items(page)).toHaveCount(SAMPLE_COUNT);
  // The sample's challenge has full days behind it, so its badges carry the day they were earned.
  await page.goto("/achievements");
  const laced = page.locator(".badge").filter({ has: page.getByText("Laced up", { exact: true }) });
  await expect(laced).toContainText(/Earned [A-Z][a-z]{2} \d{1,2}, \d{4}/);
  for (const path of ["/board", "/calendar", "/daily", "/achievements", "/notifications"]) {
    await page.goto(path);
    await expect(banner(page)).toBeVisible();
  }

  // Notifications: a short note instead of the setup.
  await expect(page.getByText("Notifications aren't available in the demo.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Turn on notifications/ })).toHaveCount(0);
  expect(await violations(page)).toEqual([]);
});

test("Reset demo brings the sample back exactly, and a second visitor has a separate sample", async ({ page, browser }, testInfo) => {
  await startDemo(page);
  const before = await sampleState(page);
  expect(before).toHaveLength(SAMPLE_COUNT);

  // Change things: tick an item, add one of our own.
  await page.goto("/");
  await page.getByRole("link", { name: /^Pocket Pantry: \d+ overdue/ }).click();
  await page.getByRole("checkbox", { name: `Done: ${OVERDUE_TITLE}` }).check();
  await addItem(page, "My own demo item");
  await page.goto("/everything");
  await expect(items(page)).toHaveCount(SAMPLE_COUNT + 1);

  // A second visitor, in a separate browser, gets their own sample and sees none of that.
  const other = await browser.newContext({ baseURL: String(testInfo.project.use.baseURL), timezoneId: "Europe/Berlin" });
  const second = await other.newPage();
  await startDemo(second);
  await second.goto("/everything");
  await expect(items(second)).toHaveCount(SAMPLE_COUNT);
  await expect(second.getByText("My own demo item")).toHaveCount(0);
  expect(await sampleState(second)).toEqual(before);
  await other.close();

  // Reset: the added item is gone, the tick is undone, everything else is as it was.
  await banner(page).getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  expect(await sampleState(page)).toEqual(before);
  await expect(page.getByText("My own demo item")).toHaveCount(0);
});

test("Sign up signs the demo out; a real account then starts empty with no banner, and the reset request does nothing to it", async ({ page }) => {
  await startDemo(page);
  const field = await resetActionField(page);

  // The replayed reset request works for the demo account itself (so the test below proves something).
  await addItem(page, "Gone after a replayed reset");
  const replay = async () => page.request.post("/", { multipart: { [field]: "" } });
  expect((await replay()).ok()).toBe(true);
  await page.goto("/everything");
  await expect(page.getByText("Gone after a replayed reset")).toHaveCount(0);
  await expect(items(page)).toHaveCount(SAMPLE_COUNT);

  await banner(page).getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);

  // A real account: the first-run screen, none of the demo, no banner, no reset.
  await signInNewAccount(page, "demo-after");
  await expect(page.getByText("You have no projects or items yet.")).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reset demo" })).toHaveCount(0);
  await page.goto("/everything");
  await expect(page.getByText(OVERDUE_TITLE)).toHaveCount(0);

  // Sending the reset request as the real account changes nothing.
  await page.goto("/inbox");
  await addItem(page, "Real work that must survive");
  expect((await replay()).ok()).toBe(true);
  await page.goto("/everything");
  await expect(items(page)).toHaveCount(1);
  await expect(page.getByText("Real work that must survive")).toBeVisible();
  await expect(page.getByText(OVERDUE_TITLE)).toHaveCount(0);
});

test("signing in for real while a demo session is still open lands in the real account", async ({ page }) => {
  await startDemo(page);
  // The demo button on the sign-in page never replaces a session that is already open.
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(banner(page)).toBeVisible();

  await signInNewAccount(page, "demo-over");
  await expect(page.getByText("You have no projects or items yet.")).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  await page.goto("/everything");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
});

test("a real account never sees the banner", async ({ page }) => {
  await signInNewAccount(page, "demo-never");
  for (const path of ["/", "/projects", "/inbox", "/everything", "/notifications"]) {
    await page.goto(path);
    await expect(banner(page)).toHaveCount(0);
  }
});

test("the sign-in page says plainly when the demo can't start", async ({ page }) => {
  await page.goto("/sign-in?error=demo-off");
  await expect(page.locator("main").getByRole("alert")).toHaveText("The demo isn't available right now.");
  await page.goto("/sign-in?error=demo-busy");
  await expect(page.locator("main").getByRole("alert")).toHaveText("The demo is busy. Try again in a few minutes.");
  await page.goto("/sign-in?error=<script>");
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
});

test("the demo starts with a made-up challenge partway through, an earlier attempt that reset, and rules; Reset demo brings them back", async ({ page }) => {
  await watchPolicyViolations(page);
  await startDemo(page);
  await page.goto("/daily");
  const card = page.getByRole("article", { name: "30-day reset" });
  await expect(card.getByText("Day 7 of 30", { exact: true })).toBeVisible();
  await expect(card.getByText("2 of 4 done today")).toBeVisible();
  await expect(card.getByRole("link", { name: /example\.com/ })).toHaveAttribute("href", "https://example.com/walks");
  for (const [area, rule] of [
    ["Work", "Ship something small every week"],
    ["Fitness", "Move every day, even if it is only a walk"],
    ["Character", "Say thank you first"],
    ["Lifestyle", "Screens off an hour before bed"],
  ]) {
    await expect(page.getByRole("region", { name: area, exact: true }).getByText(rule, { exact: true })).toBeVisible();
  }
  // The earlier attempt that reset is listed on the challenge's page, and the challenge uses the visitor's zone.
  await card.getByRole("link", { name: "30-day reset" }).click();
  await expect(page.getByRole("table", { name: "Past attempts" })).toContainText("reached day 7 · reset");
  await expect(page.getByText("Days turn over at midnight, Europe/Berlin time")).toBeVisible();

  // Change things: tick, add a rule, delete a rule. Reset puts the sample back.
  await page.goto("/daily");
  await card.getByRole("checkbox", { name: /Plan tomorrow/ }).check();
  await expect(card.getByText("3 of 4 done today")).toBeVisible();
  await page.locator("#new-rule-area").selectOption("work");
  await page.locator("#new-rule-body").fill("My own demo rule");
  await page.getByRole("button", { name: "Add rule" }).click();
  await expect(page.getByText("My own demo rule", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit rules" }).click();
  await page.getByRole("button", { name: "Delete rule: Say thank you first" }).click();
  await expect(page.getByText("Say thank you first", { exact: true })).toHaveCount(0);
  await banner(page).getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await page.goto("/daily");
  await expect(page.getByText("My own demo rule")).toHaveCount(0);
  await expect(page.getByText("Say thank you first", { exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "30-day reset" }).getByText("Day 7 of 30", { exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "30-day reset" }).getByText("2 of 4 done today")).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

function ratio(a: number[], b: number[]): number {
  const lum = ([r, g, bl]: number[]) => {
    const c = [r, g, bl].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("the banner is readable and fits at 390px and 320px, in light and dark", async ({ page }) => {
  await watchPolicyViolations(page);
  await startDemo(page);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    // The theme follows the device unless the person has chosen one.
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/", "/notifications"]) {
        await page.goto(path);
        const note = banner(page);
        await expect(note).toBeVisible();
        const box = (await note.boundingBox())!;
        expect(box.x, `${scheme} ${width}px ${path}: banner starts inside the screen`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${scheme} ${width}px ${path}: banner ends inside the screen`).toBeLessThanOrEqual(width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${scheme} ${width}px ${path}: scrolls sideways`).toBeLessThanOrEqual(width);
        for (const name of ["Reset demo", "Sign up"]) {
          const button = (await note.getByRole("button", { name }).boundingBox())!;
          expect(button.x + button.width, `${name} fits`).toBeLessThanOrEqual(width);
          expect(button.height, `${name} is a comfortable target`).toBeGreaterThanOrEqual(36);
        }
      }
    }
    // Text against the banner's own background: at least 4.5 to 1.
    const colours = await banner(page).evaluate((el) => {
      const rgb = (v: string) => (v.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const text = el.querySelector(".demo-banner-text")!;
      return { text: rgb(getComputedStyle(text).color), ground: rgb(getComputedStyle(el).backgroundColor) };
    });
    expect(ratio(colours.text, colours.ground), `${scheme} text contrast`).toBeGreaterThanOrEqual(4.5);
  }
  expect(await violations(page)).toEqual([]);
});
