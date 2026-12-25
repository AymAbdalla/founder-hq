import { expect, test, type Locator, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slice 66: the focus timer. A tile in the side menu (a button above the tabs on a phone)
// opens a small panel: pick a split, start, and the clock keeps going across pages, reloads
// and tabs. When focus time ends nothing starts by itself: a pop-up asks whether to take the
// break or power through.

const opener = (page: Page) => page.getByRole("button", { name: /^Focus timer/ });
const panel = (page: Page) => page.getByRole("region", { name: "Focus timer" });
const clock = (page: Page) => panel(page).getByRole("timer");
const ask = (page: Page) => page.getByRole("dialog");
const pad = (page: Page) => page.getByRole("complementary", { name: "Scratch pad" });
const press = (page: Page, name: string | RegExp) => panel(page).getByRole("button", { name }).click();

// Minutes and seconds shown on a clock, as seconds.
async function seconds(clockFace: Locator): Promise<number> {
  const text = (await clockFace.textContent()) ?? "";
  const found = text.match(/(\d\d):(\d\d)/);
  if (!found) throw new Error(`No clock in "${text}"`);
  return Number(found[1]) * 60 + Number(found[2]);
}

async function watchPolicyViolations(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = seen;
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);

async function begin(page: Page, label: string, path = "/board") {
  await page.clock.install();
  await signInNewAccount(page, label);
  await page.goto(path);
  await opener(page).click();
  await expect(panel(page)).toBeVisible();
}
async function ownSplit(page: Page, focus: string, rest: string) {
  await panel(page).getByRole("radio", { name: "My own" }).check();
  await panel(page).getByRole("spinbutton", { name: "Focus minutes" }).fill(focus);
  await panel(page).getByRole("spinbutton", { name: "Break minutes" }).fill(rest);
}

test.use({ viewport: { width: 1280, height: 800 } });

test.describe("slice 66: the focus timer", () => {
  test("the side menu tile opens the panel with the splits; a round counts down and keeps its place across pages and a reload", async ({ page }) => {
    await watchPolicyViolations(page);
    await begin(page, "focus-a");
    await expect(page.locator("aside.rail").getByRole("button", { name: /^Focus timer/ })).toBeVisible();

    // The three offered splits and the person's own, with 25 and 5 chosen and sound on.
    for (const name of ["25 min focus, 5 min break", "45 min focus, 15 min break", "50 min focus, 10 min break", "My own"]) {
      await expect(panel(page).getByRole("radio", { name })).toBeVisible();
    }
    await expect(panel(page).getByRole("radio", { name: "25 min focus, 5 min break" })).toBeChecked();
    await expect(panel(page).getByRole("checkbox", { name: "Sound" })).toBeChecked();

    // An own split outside the limits is pulled back inside them.
    await ownSplit(page, "500", "0");
    await press(page, "Start focus");
    await expect(clock(page)).toHaveText(/^(120:00|119:5\d)$/);
    await press(page, "Stop");

    await panel(page).getByRole("radio", { name: "45 min focus, 15 min break" }).check();
    await press(page, "Start focus");
    await expect(clock(page)).toHaveText(/^(45:00|44:5\d)$/);
    await page.clock.fastForward("05:00");
    expect(await seconds(clock(page))).toBeLessThanOrEqual(40 * 60);
    expect(await seconds(clock(page))).toBeGreaterThan(39 * 60);
    // The tile shows the clock too.
    await expect(opener(page)).toContainText(/Focus\s*(40:00|39:\d\d)/);

    // Another page: the clock is still going, and the panel is still open.
    await page.locator("aside.rail").getByRole("link", { name: "Inbox", exact: true }).click();
    await expect(page).toHaveURL(/\/inbox$/);
    expect(await seconds(clock(page))).toBeGreaterThan(39 * 60);

    // A reload keeps the round where it was.
    await page.reload();
    await expect(opener(page)).toContainText(/Focus\s*(40:00|39:\d\d)/);
    await opener(page).click();
    expect(await seconds(clock(page))).toBeGreaterThan(39 * 60);

    // Paused, the clock stands still; resumed, it goes on from the same place.
    await press(page, "Pause");
    const paused = await seconds(clock(page));
    await page.clock.fastForward("03:00");
    expect(await seconds(clock(page))).toBe(paused);
    await press(page, "Resume");
    await page.clock.fastForward("01:00");
    expect(await seconds(clock(page))).toBeLessThanOrEqual(paused - 60);
    expect(await seconds(clock(page))).toBeGreaterThan(paused - 70);

    await press(page, "Stop");
    await expect(panel(page).getByRole("button", { name: "Start focus" })).toBeVisible();
    await expect(opener(page)).not.toContainText(/\d\d:\d\d/);
    expect(await violations(page)).toEqual([]);
  });

  test("when focus time ends a pop-up asks; no break starts by itself; power through asks again after 10 minutes; the next round waits", async ({ page }) => {
    await begin(page, "focus-b");
    await press(page, "Start focus");
    await page.clock.fastForward("25:00");

    await expect(ask(page)).toBeVisible();
    await expect(ask(page)).toContainText("25 minutes done");
    await expect(ask(page)).toContainText("Take your 5-minute break, or power through?");
    // Nothing started by itself: three minutes on it is still asking, and the tile counts extra time.
    await page.clock.fastForward("03:00");
    await expect(ask(page)).toBeVisible();
    await expect(opener(page)).toContainText(/Time's up\s*\+03:0\d/);
    // Escape does not answer the question.
    await page.keyboard.press("Escape");
    await expect(ask(page)).toBeVisible();
    // The pop-up is there after a reload too.
    await page.reload();
    await expect(ask(page)).toBeVisible();

    await ask(page).getByRole("button", { name: "Power through" }).click();
    await expect(ask(page)).toBeHidden();
    await expect(opener(page)).toContainText("Extra time");
    await page.clock.fastForward("09:00");
    await expect(ask(page)).toBeHidden();
    await page.clock.fastForward("01:00");
    await expect(ask(page)).toBeVisible();
    await expect(ask(page)).toContainText("38 minutes done");

    await ask(page).getByRole("button", { name: "Take the break" }).click();
    await expect(ask(page)).toBeHidden();
    await expect(opener(page)).toContainText(/Break\s*(05:00|04:5\d)/);
    await expect(page.getByRole("status").filter({ hasText: "Break started" })).toContainText("5 minutes");

    // The break ends; round 2 does not start until it is asked for.
    await page.clock.fastForward("05:00");
    await expect(opener(page)).toContainText("Break over");
    await page.clock.fastForward("20:00");
    await expect(opener(page)).toContainText("Break over");
    await expect(ask(page)).toBeHidden();
    await opener(page).click();
    await press(page, "Start round 2");
    await expect(clock(page)).toHaveText(/^(25:00|24:5\d)$/);
    await expect(panel(page)).toContainText("Round 2");
  });

  test("a pop-up left unanswered for 10 minutes stops the timer and says so", async ({ page }) => {
    await begin(page, "focus-c");
    await press(page, "Start focus");
    await page.clock.fastForward("25:00");
    await expect(ask(page)).toBeVisible();
    await page.clock.fastForward("09:30");
    await expect(ask(page)).toBeVisible();
    await page.clock.fastForward("00:31");
    await expect(ask(page)).toBeHidden();
    await expect(opener(page)).not.toContainText(/\d\d:\d\d/);
    await expect(panel(page)).toContainText("No answer for 10 minutes, so the timer stopped.");
    await expect(panel(page).getByRole("button", { name: "Start focus" })).toBeVisible();
  });

  test("every fourth break is three times as long, and a break can be skipped", async ({ page }) => {
    await begin(page, "focus-d");
    await ownSplit(page, "5", "2");
    await press(page, "Start focus");
    for (let round = 1; round <= 4; round++) {
      await expect(panel(page)).toContainText(`Round ${round}`);
      await page.clock.fastForward("05:00");
      await ask(page).getByRole("button", { name: "Take the break" }).click();
      // The clock runs on while the test looks, so the first few seconds of the break all count.
      await expect(clock(page)).toHaveText(round === 4 ? /^(06:00|05:5\d)$/ : /^(02:00|01:5\d)$/);
      if (round === 4) break;
      await press(page, "Skip the break");
      await press(page, `Start round ${round + 1}`);
    }
  });
});

test.describe("slice 66: the page beside the timer", () => {
  // The timer's tile changes every second. That must not redraw the page beside it: while a
  // page is still arriving, a redraw from above makes the browser keep a second, hidden copy.
  test("a page opened while the clock runs is drawn once, and the keyboard goes from a task's title straight to its priority", async ({ page }) => {
    await page.clock.install();
    const email = await signInNewAccount(page, "focus-once");
    localSql(`insert into public.items (account_id, title) values ((select id from auth.users where email = ${sqlText(email)}), 'Label the bins')`);
    await page.goto("/board");
    await opener(page).click();
    await press(page, "Start focus");
    for (const path of ["/achievements", "/calendar", "/inbox", "/"]) {
      await page.goto(path);
      await expect(opener(page)).toContainText(/Focus\s*2\d:\d\d/);
      await page.clock.fastForward("00:03");
      await expect(page.locator(".page-head"), path).toHaveCount(1);
      await expect(page.locator("h1"), path).toHaveCount(1);
    }
    await page.goto("/inbox");
    await page.getByRole("link", { name: "Label the bins" }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("combobox", { name: "Priority: Label the bins" })).toBeFocused();
  });
});

test.describe("slice 66: beside the scratch pad", () => {
  const boxOf = async (part: Locator) => (await part.boundingBox())!;
  const apart = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
    a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
  const noSideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

  for (const width of [761, 800, 900, 1024, 1063, 1064, 1280, 1459, 1460, 1600, 1959, 1960, 2560]) {
    test(`at ${width} wide the open timer panel and the open scratch pad do not cover each other`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await begin(page, `focus-w${width}`);
      await press(page, "Start focus");
      if (!(await pad(page).isVisible())) await page.getByRole("button", { name: "Scratch pad" }).click();
      await expect(pad(page)).toBeVisible();
      await expect(panel(page)).toBeVisible();
      const timer = await boxOf(panel(page));
      expect(apart(timer, await boxOf(pad(page)))).toBe(true);
      expect(timer.x).toBeGreaterThanOrEqual(0);
      expect(timer.x + timer.width).toBeLessThanOrEqual(width);
      expect(timer.y).toBeGreaterThanOrEqual(0);
      expect(await noSideways(page)).toBe(true);
    });
  }

  for (const width of [320, 390]) {
    test(`on a ${width} wide phone the timer button sits clear of the Note button and the tabs, and the panel fits the screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 780 });
      await page.clock.install();
      await signInNewAccount(page, `focus-p${width}`);
      await page.goto("/board");
      const note = page.getByRole("button", { name: "Note", exact: true });
      await expect(opener(page)).toBeVisible();
      await expect(note).toBeVisible();
      const button = await boxOf(opener(page));
      expect(apart(button, await boxOf(note))).toBe(true);
      expect(apart(button, await boxOf(page.locator("nav.tabbar")))).toBe(true);
      expect(button.height).toBeGreaterThanOrEqual(44);

      await opener(page).click();
      await press(page, "Start focus");
      const timer = await boxOf(panel(page));
      expect(timer.x).toBeGreaterThanOrEqual(0);
      expect(timer.x + timer.width).toBeLessThanOrEqual(width);
      expect(timer.y).toBeGreaterThanOrEqual(0);
      expect(await noSideways(page)).toBe(true);
      // With the clock running the button is wider; it still clears the Note button.
      await panel(page).getByRole("button", { name: "Close" }).click();
      await expect(opener(page)).toContainText(/2\d:\d\d/);
      expect(apart(await boxOf(opener(page)), await boxOf(note))).toBe(true);

      // The pop-up fits the screen, and the scratch pad still opens over everything.
      await page.clock.fastForward("25:00");
      const popup = await boxOf(ask(page));
      expect(popup.x).toBeGreaterThanOrEqual(0);
      expect(popup.x + popup.width).toBeLessThanOrEqual(width);
      // The button is at its widest while it counts extra time; it still clears the Note button.
      await expect(opener(page)).toContainText("Time's up");
      expect(apart(await boxOf(opener(page)), await boxOf(note))).toBe(true);
      await ask(page).getByRole("button", { name: "Take the break" }).click();
      await note.click();
      await expect(pad(page)).toBeVisible();
      await expect(opener(page)).toBeHidden();
    });
  }
});

// Plan slice 67: the focus log. Each round that ends is saved once, with its task; Today shows
// the day's focus; a task row can start the timer on that task.
test.describe("slice 67: the focus log", () => {
  const owner = (email: string) => `(select id from auth.users where email = ${sqlText(email)})`;
  const logged = (email: string) =>
    sqlRows(
      `select focus_minutes, planned_minutes, ended, (select title from public.items i where i.id = f.item_id) as task from public.focus_sessions f where account_id = ${owner(email)} order by ended_at, created_at`,
    );
  const tile = (page: Page) => page.getByRole("region", { name: "Focus today" });
  // The server refuses a round that ended in the future, so the test's clock starts in the past
  // and is moved forward from there.
  const BACK_MS = 100 * 60_000;
  // Near midnight the rounds below belong to yesterday, and Today's tile rightly leaves them out.
  const sameDay = () => new Date(Date.now() - BACK_MS).toDateString() === new Date().toDateString();

  test("a task row starts the timer on that task; each round is saved once with its minutes; Today adds them up; another account sees none", async ({ page, browser }) => {
    await page.clock.install({ time: Date.now() - BACK_MS });
    const email = await signInNewAccount(page, "focus-log-a");
    localSql(`insert into public.items (account_id, title) values (${owner(email)}, 'Write the pricing page'), (${owner(email)}, 'Reply to the fabric supplier')`);
    await page.goto("/");
    await expect(tile(page)).toContainText("No focus yet today.");

    // The Focus button on a task row opens the timer with that task chosen.
    await page.goto("/inbox");
    await page.getByRole("button", { name: "Focus on: Write the pricing page" }).click();
    await expect(panel(page).getByRole("combobox", { name: "Task" })).toHaveValue(/.+/);
    await expect(panel(page).getByRole("combobox", { name: "Task" }).getByRole("option", { selected: true })).toHaveText("Write the pricing page");
    await press(page, "Start focus");
    await expect(opener(page)).toContainText("Write the pricing page");
    await page.locator("aside.rail").getByRole("link", { name: "Today", exact: true }).click();
    await expect(tile(page)).toBeVisible();

    // Nothing is saved while the pop-up waits. Power through for 10 minutes, then the break:
    // one row of 35 minutes, and the tile on the open page shows it without a reload.
    await page.clock.fastForward("25:00");
    await expect(ask(page)).toBeVisible();
    expect(logged(email)).toEqual([]);
    await ask(page).getByRole("button", { name: "Power through" }).click();
    await page.clock.fastForward("10:00");
    await ask(page).getByRole("button", { name: "Take the break" }).click();
    await expect.poll(() => logged(email)).toEqual([{ focus_minutes: 35, planned_minutes: 25, ended: "break", task: "Write the pricing page" }]);
    if (sameDay()) {
      await expect(tile(page)).toContainText("35 min");
      await expect(tile(page)).toContainText("1 round");
    }

    // Round 2 on another task, stopped after 13 minutes: its minutes count, the round does not.
    await press(page, "Skip the break");
    await panel(page).getByRole("combobox", { name: "Task" }).selectOption({ label: "Reply to the fabric supplier" });
    await press(page, "Start round 2");
    await page.clock.fastForward("13:20");
    await press(page, "Stop");
    await expect.poll(() => logged(email)).toHaveLength(2);
    expect(logged(email)[1]).toEqual({ focus_minutes: 13, planned_minutes: 25, ended: "stopped", task: "Reply to the fabric supplier" });
    if (sameDay()) {
      await expect(tile(page)).toContainText("48 min");
      await expect(tile(page)).toContainText("1 round");
    }

    // A round stopped in its first minute saves nothing.
    await press(page, "Start focus");
    await page.clock.fastForward("00:40");
    await press(page, "Stop");
    // A pop-up nobody answers: the round is saved up to when the pop-up appeared.
    await press(page, "Start focus");
    await page.clock.fastForward("25:00");
    await page.clock.fastForward("10:01");
    await expect.poll(() => logged(email)).toHaveLength(3);
    expect(logged(email)[2]).toMatchObject({ focus_minutes: 25, ended: "no_answer" });
    await page.reload();
    await page.clock.fastForward("00:05");
    expect(logged(email)).toHaveLength(3);

    // Another account sees none of it.
    const other = await browser.newContext();
    const theirs = await other.newPage();
    const second = await signInNewAccount(theirs, "focus-log-b");
    localSql(`insert into public.items (account_id, title) values (${owner(second)}, 'Their own task')`);
    await theirs.goto("/");
    await expect(tile(theirs)).toContainText("No focus yet today.");
    await expect(theirs.getByRole("button", { name: /^Focus timer/ })).not.toContainText(/\d\d:\d\d/);
    expect(logged(second)).toEqual([]);
    await other.close();
  });

  test("a round that ends while HQ cannot be reached is kept and saved when the connection returns", async ({ page, context }) => {
    await page.clock.install({ time: Date.now() - BACK_MS });
    const email = await signInNewAccount(page, "focus-log-c");
    await page.goto("/board");
    await opener(page).click();
    await press(page, "Start focus");
    await page.clock.fastForward("25:00");
    await context.setOffline(true);
    await ask(page).getByRole("button", { name: "Take the break" }).click();
    await expect(opener(page)).toContainText("Break");
    await page.clock.fastForward("00:10");
    expect(logged(email)).toEqual([]);
    await context.setOffline(false);
    await page.clock.fastForward("00:40");
    await expect.poll(() => logged(email)).toEqual([{ focus_minutes: 25, planned_minutes: 25, ended: "break", task: null }]);
  });
});
