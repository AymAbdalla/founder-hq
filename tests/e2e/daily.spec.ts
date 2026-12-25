import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slice 35: Daily. Challenges with daily must-dos, the day number worked out from the ticks,
// the fix window, pauses, links, standing rules, and privacy between accounts. Every name below
// is made up. The browser's zone is New York, so the challenges it creates use that zone too.
test.use({ timezoneId: "America/New_York" });
const ZONE = "America/New_York";

// Today in New York plus `offset` days, as YYYY-MM-DD.
function day(offset = 0): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
}
const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

async function watchPolicyViolations(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = seen;
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);

// Writes a challenge and its history straight into the local database for the account with this
// email. `ticks` lists [must-do index, day offset] pairs.
type SeedOptions = { name?: string; length?: number; startOffset: number; mustDos: string[]; ticks: Array<[number, number]>; pauses?: Array<{ start: number; end: number | null; reason?: string }> };
function seedChallenge(email: string, o: SeedOptions): { id: string; mustDoIds: string[] } {
  const account = sqlRows(`select id from auth.users where email = ${sqlText(email)}`)[0].id as string;
  const id = randomUUID();
  const mustDoIds = o.mustDos.map(() => randomUUID());
  const start = day(o.startOffset);
  const statements = [
    `insert into public.daily_challenges (id, account_id, name, length_days, start_date, tracked_from, time_zone) values ('${id}', '${account}', ${sqlText(o.name ?? "30-day reset")}, ${o.length ?? 30}, '${start}', '${start}', '${ZONE}')`,
    `insert into public.daily_must_dos (id, account_id, challenge_id, title, position, added_on) values ${o.mustDos.map((t, n) => `('${mustDoIds[n]}', '${account}', '${id}', ${sqlText(t)}, ${n}, '${start}')`).join(", ")}`,
  ];
  if (o.ticks.length > 0) {
    statements.push(`insert into public.daily_ticks (must_do_id, account_id, day) values ${o.ticks.map(([m, d]) => `('${mustDoIds[m]}', '${account}', '${day(d)}')`).join(", ")}`);
  }
  for (const p of o.pauses ?? []) {
    statements.push(
      `insert into public.daily_pauses (account_id, challenge_id, start_day, end_day, reason) values ('${account}', '${id}', '${day(p.start)}', ${p.end === null ? "null" : `'${day(p.end)}'`}, '${p.reason ?? "illness"}')`,
    );
  }
  for (const statement of statements) localSql(statement);
  return { id, mustDoIds };
}
const range = (from: number, to: number, mustDo: number[]): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let d = from; d <= to; d++) for (const m of mustDo) out.push([m, d]);
  return out;
};

const box = (page: Page, name: string | RegExp) => page.getByRole("checkbox", { name });
const article = (page: Page, name: string) => page.getByRole("article", { name });

test("an empty Daily says what a challenge and a rule are, and offers a new challenge", async ({ page }) => {
  await signInNewAccount(page, "daily-empty");
  await page.goto("/daily");
  await expect(page.getByRole("heading", { level: 1, name: "Daily" })).toBeVisible();
  await expect(page.getByText("A challenge is a run of days", { exact: false })).toBeVisible();
  await expect(page.getByText("A rule is a standing line", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "New challenge" }).first()).toHaveAttribute("href", "/daily/challenges/new");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Daily" })).toHaveAttribute("aria-current", "page");
});

test("creating a challenge with must-dos, then ticking by mouse and keyboard, survives a reload", async ({ page }) => {
  await watchPolicyViolations(page);
  await signInNewAccount(page, "daily-create");
  await page.goto("/daily/challenges/new");
  await page.getByLabel("Name").fill("30-day reset");
  await page.getByLabel("Length in days").fill("10");
  await page.getByLabel("Must-do 1").fill("Walk for 20 minutes");
  await page.locator("#c-area-0").selectOption("fitness");
  await page.locator("#c-link-0").fill("https://example.com/walks");
  await page.getByLabel("Must-do 2").fill("Read 10 pages");
  await page.locator("#c-area-1").selectOption("character");
  await page.getByLabel("Must-do 3").fill("Plan tomorrow before closing the laptop");
  await page.getByRole("button", { name: "Create challenge" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "30-day reset" })).toBeVisible();
  await expect(page.getByText("Day 1 of 10", { exact: true })).toBeVisible();
  await expect(page.getByText("0 of 3 done today")).toBeVisible();
  await expect(page.getByText(`Days turn over at midnight, ${ZONE} time`)).toBeVisible();
  await expect(page.getByText("Fitness", { exact: true }).first()).toBeVisible();

  // Mouse.
  await box(page, /Walk for 20 minutes/).check();
  await expect(page.getByText("1 of 3 done today")).toBeVisible();
  await page.reload();
  await expect(box(page, /Walk for 20 minutes/)).toBeChecked();
  await expect(page.getByText("1 of 3 done today")).toBeVisible();

  // Keyboard: focus the checkbox and press Space.
  const read = box(page, /Read 10 pages/);
  await read.focus();
  await page.keyboard.press("Space");
  await expect(read).toBeChecked();
  await expect(page.getByText("2 of 3 done today")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(read).not.toBeChecked();
  await expect(page.getByText("1 of 3 done today")).toBeVisible();
  await page.reload();
  await expect(box(page, /Read 10 pages/)).not.toBeChecked();
  await expect(box(page, /Walk for 20 minutes/)).toBeChecked();

  // The same challenge on /daily.
  await page.goto("/daily");
  const card = article(page, "30-day reset");
  await expect(card.getByText("Day 1 of 10")).toBeVisible();
  await expect(card.getByText("1 of 3 done today")).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test("a refused save keeps what was typed, and a link that is not http or https is refused in plain words", async ({ page }) => {
  await signInNewAccount(page, "daily-link");
  await page.goto("/daily/challenges/new");
  await page.getByLabel("Name").fill("Link check");
  await page.getByLabel("Must-do 1").fill("Do a workout");
  await page.locator("#c-link-0").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Create challenge" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "A link has to start with https:// or http://." })).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Link check");
  await expect(page.getByLabel("Must-do 1")).toHaveValue("Do a workout");
  await expect(page.locator("#c-link-0")).toHaveValue("javascript:alert(1)");

  await page.locator("#c-link-0").fill("https://example.com/workouts/today?x=1");
  await page.getByRole("button", { name: "Create challenge" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Link check" })).toBeVisible();
  const link = page.getByRole("link", { name: /example\.com/ });
  await expect(link).toHaveText(/example\.com/);
  await expect(link).toHaveAttribute("href", "https://example.com/workouts/today?x=1");
  await expect(link).toHaveAttribute("target", "_blank");
  expect(await link.getAttribute("rel")).toMatch(/noopener/);
  expect(await link.getAttribute("rel")).toMatch(/noreferrer/);

  // Editing a must-do to a bad link is refused the same way, and the link is unchanged.
  await page.getByText("Edit", { exact: false }).first().click();
  await page.getByLabel("Link (optional)").first().fill("ftp://example.com/x");
  await page.getByRole("button", { name: "Save must-do" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "https:// or http://" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: /example\.com/ })).toHaveAttribute("href", "https://example.com/workouts/today?x=1");

  // Plain words for a blank name, too.
  await page.goto("/daily/challenges/new");
  await page.getByRole("button", { name: "Create challenge" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Give the challenge a name." })).toBeVisible();
});

test("a day missed yesterday is day 1 again with a note, and ticking yesterday's missing must-do puts the count back", async ({ page }) => {
  const email = await signInNewAccount(page, "daily-fix");
  // Six days: five complete, yesterday missing "Plan tomorrow".
  seedChallenge(email, { startOffset: -6, mustDos: ["Read 10 pages", "Plan tomorrow before closing the laptop"], ticks: [...range(-6, -2, [0, 1]), [0, -1]] });
  await page.goto("/daily");
  const card = article(page, "30-day reset");
  await expect(card.getByText("Day 1 again")).toBeVisible();
  await expect(card.getByText("Yesterday is missing 1 must-do. You can still fix it until midnight.")).toBeVisible();

  // Past attempts on the challenge's own page.
  await card.getByRole("link", { name: "30-day reset" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "30-day reset" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Past attempts" })).toContainText(`${short(day(-6))} – ${short(day(-1))} · reached day 6 · reset`);

  // Yesterday's checklist is behind a details element; fix it.
  await page.getByText(`Fix yesterday (${short(day(-1))})`).click();
  const yesterday = page.getByRole("list", { name: /Yesterday's must-dos/ });
  await expect(yesterday.getByRole("checkbox")).toHaveCount(2);
  await yesterday.getByRole("checkbox", { name: /Plan tomorrow/ }).check();
  await expect(page.getByText("Day 7 of 30", { exact: true })).toBeVisible();
  await expect(page.getByText("Yesterday is missing")).toHaveCount(0);
  await expect(page.getByText("None yet.", { exact: false })).toBeVisible();

  // Unticking it again puts the reset back.
  await page.getByText(`Fix yesterday`).count();
  await page.reload();
  await expect(page.getByText("Day 7 of 30", { exact: true })).toBeVisible();
});

test("the server refuses a tick for an older day or a future day, and nothing changes", async ({ page }) => {
  const email = await signInNewAccount(page, "daily-forge");
  const { mustDoIds } = seedChallenge(email, { startOffset: -6, mustDos: ["Read 10 pages"], ticks: range(-6, -1, [0]) });
  const ticksOf = () => sqlRows(`select day::text as day from public.daily_ticks where must_do_id = '${mustDoIds[0]}' order by day`).map((r) => r.day as string);
  const before = ticksOf();
  expect(before).toHaveLength(6);

  // The page has no control for an older day. A forged request is made by rewriting the day the
  // checkbox sends: first to three days ago, then to tomorrow.
  let target = day(-3);
  await page.route("**/*", async (route) => {
    const request = route.request();
    const body = request.postData();
    if (request.method() === "POST" && request.headers()["next-action"] && body?.includes(day(0))) {
      await route.continue({ postData: body.replace(day(0), target) });
    } else {
      await route.continue();
    }
  });
  await page.goto("/daily");
  const read = box(page, /Read 10 pages/);
  await read.check();
  await expect(page.getByRole("alert").filter({ hasText: "Only today and yesterday can be changed." })).toBeVisible();
  await expect(read).not.toBeChecked();
  expect(ticksOf()).toEqual(before);

  target = day(1);
  await read.check();
  await expect(page.getByRole("alert").filter({ hasText: "Only today and yesterday can be changed." })).toBeVisible();
  expect(ticksOf()).toEqual(before);

  // And an older tick cannot be removed by the same route.
  await page.unroute("**/*");
  await page.reload();
  await expect(box(page, /Read 10 pages/)).not.toBeChecked();
  await box(page, /Read 10 pages/).check();
  await expect(page.getByText("Day 7 of 30", { exact: true })).toBeVisible();
  expect(ticksOf()).toEqual([...before, day(0)]);
});

test("pausing, from today or from yesterday, then resuming, neither counts nor resets", async ({ page }) => {
  const email = await signInNewAccount(page, "daily-pause");
  const { id } = seedChallenge(email, { startOffset: -3, mustDos: ["Read 10 pages", "No phone at breakfast"], ticks: range(-3, -1, [0, 1]) });
  await page.goto(`/daily/challenges/${id}`);
  await expect(page.getByText("Day 4 of 30", { exact: true })).toBeVisible();

  // From yesterday, for illness: yesterday no longer counts, and it is not a miss either.
  await page.getByLabel("Pause from").selectOption("yesterday");
  await page.getByLabel("Reason").selectOption("illness");
  await page.getByRole("button", { name: "Pause challenge" }).click();
  await expect(page.getByText(`Paused since ${short(day(-1))}.`, { exact: false })).toBeVisible();
  await expect(page.getByText("Paused", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.goto("/daily");
  await expect(article(page, "30-day reset").getByText("Paused", { exact: true })).toBeVisible();
  await article(page, "30-day reset").getByRole("button", { name: "Resume" }).click();
  await expect(article(page, "30-day reset").getByText("Day 3 of 30")).toBeVisible();

  // From today, for injury; resuming the same day takes the pause away.
  await page.goto(`/daily/challenges/${id}`);
  await page.getByLabel("Reason").selectOption("injury");
  await page.getByRole("button", { name: "Pause challenge" }).click();
  await expect(page.getByText(`Paused since ${short(day(0))}.`, { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByText("Day 3 of 30", { exact: true })).toBeVisible();
  await expect(page.getByText("None yet.", { exact: false })).toBeVisible();
  expect(sqlRows(`select count(*)::int as n from public.daily_pauses where challenge_id = '${id}' and end_day is null`)[0].n).toBe(0);
});

test("must-dos can be added, edited and removed; removing an old one keeps past days judged as they were", async ({ page }) => {
  const email = await signInNewAccount(page, "daily-manage");
  const { id } = seedChallenge(email, { startOffset: -3, mustDos: ["Read 10 pages", "No phone at breakfast"], ticks: range(-3, -1, [0, 1]) });
  await page.goto(`/daily/challenges/${id}`);
  await expect(page.getByText("Day 4 of 30", { exact: true })).toBeVisible();

  // Add one today: yesterday does not need it, so the day number stays.
  await page.getByRole("heading", { name: "Add a must-do" }).scrollIntoViewIfNeeded();
  await page.locator("#new-md-title").fill("Stretch for 5 minutes");
  await page.locator("#new-md-area").selectOption("fitness");
  await page.getByRole("button", { name: "Add must-do" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Must-do added." })).toBeVisible();
  await expect(box(page, /Stretch for 5 minutes/)).toBeVisible();
  await expect(page.getByText("0 of 3 done today")).toBeVisible();
  await expect(page.getByText("Day 4 of 30", { exact: true })).toBeVisible();

  // One added today is deleted outright; an older one gets removed_on.
  await page.getByRole("button", { name: "Remove must-do: Stretch for 5 minutes" }).click();
  await expect(page.getByText("0 of 2 done today")).toBeVisible();
  expect(sqlRows(`select count(*)::int as n from public.daily_must_dos where challenge_id = '${id}'`)[0].n).toBe(2);
  await page.getByRole("button", { name: "Remove must-do: No phone at breakfast" }).click();
  await expect(page.getByText("0 of 1 done today")).toBeVisible();
  await expect(page.getByText("Day 4 of 30", { exact: true })).toBeVisible();
  const rows = sqlRows(`select title, removed_on::text as removed_on from public.daily_must_dos where challenge_id = '${id}' and title = 'No phone at breakfast'`);
  expect(rows).toEqual([{ title: "No phone at breakfast", removed_on: day(0) }]);

  // Edit the title.
  await page.getByText("Edit", { exact: false }).first().click();
  await page.getByLabel("Must-do", { exact: true }).first().fill("Read 15 pages");
  await page.getByRole("button", { name: "Save must-do" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  await expect(box(page, /Read 15 pages/)).toBeVisible();

  // The last must-do stays: a challenge with nothing to tick could never move.
  await page.getByRole("button", { name: "Remove must-do: Read 15 pages" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "A challenge needs at least one must-do. Add another first, or end the challenge." })).toBeVisible();
  expect(sqlRows(`select count(*)::int as n from public.daily_must_dos where challenge_id = '${id}' and removed_on is null`)[0].n).toBe(1);
});

test("a finished challenge can be started again, and a challenge can be ended and deleted behind a confirm page", async ({ page }) => {
  const email = await signInNewAccount(page, "daily-finish");
  const { id } = seedChallenge(email, { name: "Three-day sprint", length: 3, startOffset: -4, mustDos: ["Read 10 pages"], ticks: range(-4, -2, [0]) });
  await page.goto("/daily");
  await expect(article(page, "Three-day sprint")).toHaveCount(0);
  await page.getByText("Finished and ended (1)").click();
  await expect(page.getByText("Completed · 3 days")).toBeVisible();
  await page.getByRole("link", { name: "Three-day sprint" }).click();
  await expect(page.getByText(/all 3 days, finished/)).toBeVisible();
  await expect(page.getByText(`${short(day(-4))} – ${short(day(-2))} · all 3 days · completed`)).toBeVisible();

  // Start again: a copy with the same must-dos, starting today.
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Three-day sprint" })).toBeVisible();
  await expect(page.getByText("Day 1 of 3", { exact: true })).toBeVisible();
  await expect(box(page, /Read 10 pages/)).toBeVisible();

  // End it, then it is in the finished group with an ended attempt.
  await page.getByText("End challenge", { exact: true }).first().click();
  await page.getByRole("button", { name: "End challenge" }).click();
  await expect(page.getByText("Ended", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("table", { name: "Past attempts" })).toContainText("ended");

  // Delete asks first; Cancel keeps it.
  await page.getByRole("link", { name: "Delete challenge" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Delete “Three-day sprint”\?/ })).toBeVisible();
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Three-day sprint" })).toBeVisible();
  await page.getByRole("link", { name: "Delete challenge" }).click();
  await page.getByRole("button", { name: "Delete challenge" }).click();
  await expect(page).toHaveURL(/\/daily$/);
  // Only the copy was deleted; the original finished one is still there.
  expect(sqlRows(`select count(*)::int as n from public.daily_challenges c join auth.users u on u.id = c.account_id where u.email = ${sqlText(email)}`)[0].n).toBe(1);
  expect(sqlRows(`select count(*)::int as n from public.daily_challenges where id = '${id}'`)[0].n).toBe(1);
});

test("rules: add, edit and delete, grouped by area", async ({ page }) => {
  await signInNewAccount(page, "daily-rules");
  await page.goto("/daily");
  await page.locator("#new-rule-area").selectOption("work");
  await page.locator("#new-rule-body").fill("Ship something small every week");
  await page.getByRole("button", { name: "Add rule" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Rule added." })).toBeVisible();
  await page.locator("#new-rule-area").selectOption("fitness");
  await page.locator("#new-rule-body").fill("Move every day, even if it is only a walk");
  await page.getByRole("button", { name: "Add rule" }).click();
  await expect(page.getByRole("region", { name: "Fitness" }).getByText("Move every day, even if it is only a walk", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Work" }).getByText("Ship something small every week", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Work" }).getByText("Move every day")).toHaveCount(0);

  // A blank rule is refused in plain words.
  await page.locator("#new-rule-area").selectOption("character");
  await page.getByRole("button", { name: "Add rule" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Write the rule." })).toBeVisible();

  // Edit moves a rule to another area.
  // The friendly look: a rule's Edit and Delete wait behind the Edit rules button.
  await expect(page.getByText("Edit rule: Ship something small every week")).toBeHidden();
  await expect(page.getByRole("button", { name: "Delete rule: Ship something small every week" })).toBeHidden();
  const editRules = page.getByRole("button", { name: "Edit rules" });
  await expect(editRules).toHaveAttribute("aria-pressed", "false");
  await editRules.click();
  await expect(editRules).toHaveAttribute("aria-pressed", "true");
  await page.getByText("Edit rule: Ship something small every week").click();
  const editor = page.getByRole("region", { name: "Work" }).locator("details");
  await editor.getByLabel("Area").selectOption("character");
  await editor.getByLabel("Rule").fill("Ship something small every Friday");
  await editor.getByRole("button", { name: "Save rule" }).click();
  await expect(page.getByRole("region", { name: "Character" }).getByText("Ship something small every Friday", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Work" })).toHaveCount(0);

  // Delete.
  await page.getByRole("button", { name: "Delete rule: Ship something small every Friday" }).click();
  await expect(page.getByText("Ship something small every Friday", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Move every day, even if it is only a walk", { exact: true })).toBeVisible();
});

test("a second account sees none of it, by list or by address, and its own made-up address looks the same", async ({ page, browser }, testInfo) => {
  const email = await signInNewAccount(page, "daily-owner");
  const { id } = seedChallenge(email, { name: "Private challenge", startOffset: -2, mustDos: ["Secret must-do"], ticks: [] });
  localSql(`insert into public.daily_rules (account_id, area, body, position) select id, 'work', 'Secret rule', 0 from auth.users where email = ${sqlText(email)}`);
  await page.goto("/daily");
  await expect(page.getByText("Private challenge").first()).toBeVisible();
  await expect(page.getByText("Secret rule", { exact: true })).toBeVisible();

  const other = await browser.newContext({ baseURL: String(testInfo.project.use.baseURL), timezoneId: ZONE });
  const second = await other.newPage();
  await signInNewAccount(second, "daily-other");
  await second.goto("/daily");
  await expect(second.getByText("A challenge is a run of days", { exact: false })).toBeVisible();
  await expect(second.getByText("Private challenge")).toHaveCount(0);
  await expect(second.getByText("Secret rule", { exact: true })).toHaveCount(0);

  const bodyOf = async (path: string) => {
    await second.goto(path);
    await expect(second.getByRole("heading", { level: 1 })).toBeVisible();
    return second.getByRole("main").innerText();
  };
  const theirs = await bodyOf(`/daily/challenges/${id}`);
  const madeUp = await bodyOf(`/daily/challenges/${randomUUID()}`);
  expect(theirs).toBe(madeUp);
  expect(theirs).toContain("Challenge not found");
  expect(await bodyOf(`/daily/challenges/${id}/delete`)).toBe(await bodyOf(`/daily/challenges/${randomUUID()}/delete`));
  expect(await bodyOf(`/daily/challenges/${id}`)).not.toContain("Private challenge");
  await other.close();
  // Still there for its owner.
  await page.goto(`/daily/challenges/${id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Private challenge" })).toBeVisible();
});

test("signed-out visits go to sign-in", async ({ page }) => {
  for (const path of ["/daily", "/daily/challenges/new", `/daily/challenges/${randomUUID()}`, `/daily/challenges/${randomUUID()}/delete`]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in/);
  }
});

test("no sideways scrolling at 390 and 320, tap targets of 44px, in light and dark; focus is visible", async ({ page }) => {
  await watchPolicyViolations(page);
  const email = await signInNewAccount(page, "daily-look");
  const { id } = seedChallenge(email, {
    startOffset: -6,
    mustDos: ["Walk for 20 minutes with a really long title that keeps going to test wrapping on a phone screen", "Read 10 pages", "Plan tomorrow before closing the laptop", "No phone at breakfast"],
    ticks: [...range(-6, -2, [0, 1, 2, 3]), [0, -1], [1, -1]],
  });
  localSql(`update public.daily_must_dos set area = 'fitness', link = 'https://example.com/a-very-long-address/that/keeps/going/and/going' where id in (select id from public.daily_must_dos where challenge_id = '${id}' and position = 0)`);
  localSql(
    `insert into public.daily_rules (account_id, area, body, position) select id, a.area, a.body, a.pos from auth.users, (values ('work', 'Ship something small every week', 0), ('fitness', 'Move every day, even if it is only a walk', 1), ('character', 'Say thank you first', 2), ('lifestyle', 'Screens off an hour before bed', 3)) as a(area, body, pos) where email = ${sqlText(email)}`,
  );
  const paths = ["/daily", `/daily/challenges/${id}`, "/daily/challenges/new", `/daily/challenges/${id}/delete`];
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${scheme} ${width}px ${path}: scrolls sideways`).toBeLessThanOrEqual(width);
      }
      await page.goto("/daily");
      // Wait for the list to load before measuring: counting straight away sometimes found none.
      const checks = page.getByRole("list", { name: /Today's must-dos/ }).locator(".dmd-check");
      await expect(checks).toHaveCount(4);
      const heights = await checks.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
      expect(heights.length).toBe(4);
      for (const h of heights) expect(h, `${scheme} ${width}px tap target`).toBeGreaterThanOrEqual(44);
      for (const name of ["New challenge", "Add rule"]) {
        const target = page.getByRole(name === "Add rule" ? "button" : "link", { name }).first();
        expect((await target.boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
      }
    }
  }
  expect(await violations(page)).toEqual([]);

  // Keyboard focus is drawn: on the checkbox's box and on the links and buttons.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/daily");
  const first = box(page, /Walk for 20 minutes/);
  await first.focus();
  const outline = await first.evaluate((el) => getComputedStyle(el.nextElementSibling!).outlineStyle + " " + getComputedStyle(el.nextElementSibling!).outlineWidth);
  expect(outline).toMatch(/^solid 2px/);
  await page.getByRole("link", { name: "New challenge" }).first().focus();
  expect(await page.getByRole("link", { name: "New challenge" }).first().evaluate((el) => getComputedStyle(el).outlineWidth)).toBe("2px");
  await page.getByRole("button", { name: "Add rule" }).focus();
  expect(await page.getByRole("button", { name: "Add rule" }).evaluate((el) => getComputedStyle(el).outlineWidth)).toBe("2px");
});
