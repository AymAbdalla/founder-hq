import { expect, test, type Browser, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slice 33: Today is cards, not lists. Two master cards (High priority; Medium and low),
// one card per project with something overdue, due today or undated, and a "No project" card.
// Each opens its own page at /today/<card>. Invented data only.

const UTC_DAY = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const owner = (email: string) => `(select id from auth.users where email = ${sqlText(email)})`;

type Seed = { title: string; project?: string | null; kind?: string; priority?: string; date?: number; waitsOn?: string };

function seed(email: string, projects: { name: string; color?: string; status?: string }[], items: Seed[]) {
  // One statement per table: the local database tool runs one statement at a time.
  const own = owner(email);
  localSql(
    `insert into public.projects (account_id, name, status, color, created_at) values ` +
      // Made one minute apart, so "creation order" is the order listed.
      projects.map((p, n) => `(${own}, ${sqlText(p.name)}, '${p.status ?? "active"}', ${p.color ? sqlText(p.color) : "null"}, now() - interval '${projects.length - n} minutes')`).join(", "),
  );
  const projectOf = (name: string) => `(select id from public.projects where account_id = ${own} and name = ${sqlText(name)})`;
  localSql(
    `insert into public.items (account_id, project_id, title, kind, priority, due_date) values ` +
      items
        .map(
          (i) =>
            `(${own}, ${i.project ? projectOf(i.project) : "null"}, ${sqlText(i.title)}, '${i.kind ?? "todo"}', ${i.priority ? sqlText(i.priority) : "null"}, ${i.date === undefined ? "null" : sqlText(UTC_DAY(i.date))})`,
        )
        .join(", "),
  );
  const waiting = items.filter((x) => x.waitsOn);
  if (waiting.length > 0) {
    localSql(
      `insert into public.item_waits (account_id, item_id, waits_on_id) ` +
        waiting
          .map(
            (i) =>
              `select ${own}, a.id, b.id from public.items a, public.items b where a.account_id = ${own} and b.account_id = ${own} and a.title = ${sqlText(i.title)} and b.title = ${sqlText(i.waitsOn!)}`,
          )
          .join(" union all "),
    );
  }
}

const LONG = "Write the very long and wordy announcement for the whole garden club newsletter that never seems to end";
const PROJECTS = [
  { name: "Pocket Pantry", color: "blue" },
  { name: "Crumb & Co.", color: "teal" },
  { name: "Old Shop", color: "orange", status: "archived" },
  { name: "Quiet Garden", color: "gold" },
];
const ITEMS: Seed[] = [
  { title: "Fix duplicate items after syncing", project: "Pocket Pantry", priority: "high", date: -3 },
  { title: "Send the beta build", project: "Pocket Pantry", priority: "medium", date: 0 },
  { title: "Ship the new icon", project: "Pocket Pantry", date: 0 },
  { title: "Add barcode scanning", project: "Pocket Pantry", priority: "low" },
  { title: "Plan the summer release", project: "Pocket Pantry", priority: "high", date: 5 },
  { title: "Announce the release", project: "Pocket Pantry", date: 0, waitsOn: "Send the beta build" },
  { title: "Suggest recipes from leftovers", project: "Pocket Pantry", kind: "idea" },
  { title: "Print the pre-order cards", project: "Crumb & Co.", priority: "medium", date: -1 },
  { title: "Email the bakery list", project: "Crumb & Co." },
  { title: "Return the shop keys", project: "Old Shop", priority: "high", date: 0 },
  { title: LONG, project: "Quiet Garden", priority: "low" },
  { title: "Renew the domain", priority: "high", date: 0 },
];

const card = (page: Page, name: string | RegExp) => page.getByRole("link", { name: typeof name === "string" ? new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:`) : name });
const foldOf = (page: Page, name: string) => page.locator("details.tc-fold", { hasText: name });
const group = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const titleLinks = (scope: ReturnType<Page["locator"]>) => scope.locator("a.title").allTextContents();

async function watchPolicyViolations(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = seen;
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);

async function projectId(email: string, name: string): Promise<string> {
  const rows = sqlRows(`select id from public.projects where account_id = ${owner(email)} and name = ${sqlText(name)}`);
  return String(rows[0].id);
}

async function newSession(browser: Browser, baseURL: string, label: string, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ baseURL, timezoneId: "UTC", viewport });
  const page = await context.newPage();
  const email = await signInNewAccount(page, label);
  return { page, email, context };
}

test.describe("Today cards", () => {
  test.describe.configure({ mode: "serial" });
  let page: Page;
  let email: string;
  let close: () => Promise<void>;

  test.beforeAll(async ({ browser }, testInfo) => {
    const s = await newSession(browser, String(testInfo.project.use.baseURL), "tcards-main");
    page = s.page;
    email = s.email;
    close = () => s.context.close();
    seed(email, PROJECTS, ITEMS);
  });
  test.afterAll(async () => {
    await close();
  });

  test("Today is cards with counts in words and the most urgent task, with no long list", async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

    const pantry = card(page, "Pocket Pantry");
    await expect(pantry).toHaveAttribute("aria-label", "Pocket Pantry: 1 overdue, 2 due today, 1 with no date");
    await expect(pantry.locator(".tc-counts > span")).toHaveText(["1 overdue", "2 today", "1 no date"]);
    await expect(pantry).toContainText("Fix duplicate items after syncing");
    await expect(pantry).toHaveAttribute("data-pc", "blue");
    // "Overdue" is in the theme's late colour (the friendly look) as well as a word.
    const late = pantry.getByText("1 overdue");
    expect(await late.evaluate((el) => getComputedStyle(el).color)).toBe(await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--late)";
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    }));

    await expect(card(page, "Crumb & Co.")).toHaveAttribute("aria-label", "Crumb & Co.: 1 overdue, 1 with no date");
    await expect(card(page, "Crumb & Co.")).toContainText("Print the pre-order cards");
    await expect(card(page, "Crumb & Co.")).toHaveAttribute("data-pc", "teal");
    const garden = card(page, "Quiet Garden");
    await expect(garden).toHaveAttribute("aria-label", "Quiet Garden: 1 with no date");
    await expect(garden).not.toContainText("overdue");
    await expect(garden).toContainText("Write the very long");
    await expect(card(page, "No project")).toHaveAttribute("aria-label", "No project: 1 due today");
    await expect(card(page, "No project")).toContainText("Renew the domain");

    // Overdue first, then due today, then undated only; No project last; the archived project has no card.
    const names = await page.getByRole("region", { name: "Projects" }).getByRole("link").locator(".tc-name").allTextContents();
    expect(names).toEqual(["Pocket Pantry", "Crumb & Co.", "Quiet Garden", "No project"]);

    // No long list: no groups, no undated list, no Next 7 days, no Later.
    for (const name of ["Overdue", "Today", "Next 7 days", "Later", "No date"]) await expect(group(page, name)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: /No date|Next 7 days|Later/ })).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("checkbox")).toHaveCount(0);
    // Left out: archived project, waiting item, idea with no date, items due later.
    const cards = page.getByRole("region", { name: "Projects" });
    await expect(cards).not.toContainText("Old Shop");
    await expect(cards).not.toContainText("Announce the release");
    await expect(cards).not.toContainText("Suggest recipes");
    await expect(cards).not.toContainText("Plan the summer release");
  });

  test("master cards count what needs you now, and say how many more are upcoming or undated", async () => {
    await page.goto("/");
    const high = card(page, "High priority");
    const rest = card(page, "Medium and low");
    await expect(high).toHaveAttribute("aria-label", "High priority: 2 need you now, 1 more upcoming or undated");
    await expect(high.locator(".tc-big")).toHaveText("2");
    // The friendly look: the Do next card is the one filled tile; High priority is a plain tile.
    await expect(high).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(high).toContainText("1 more upcoming or undated");
    await expect(rest).toHaveAttribute("aria-label", "Medium and low: 2 need you now, 2 more upcoming or undated");
    await expect(rest.locator(".tc-big")).toHaveText("2");
    // Two across on a computer, side by side.
    const a = (await high.boundingBox())!;
    const b = (await rest.boundingBox())!;
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(b.x).toBeGreaterThan(a.x + a.width - 2);
    // Project cards sit two or more across.
    const first = (await card(page, "Pocket Pantry").boundingBox())!;
    const second = (await card(page, "Crumb & Co.").boundingBox())!;
    expect(Math.abs(first.y - second.y)).toBeLessThan(2);
  });

  test("the page order is Daily, the add box, master cards, project cards, Done today, then the grid", async () => {
    await page.goto("/");
    const y = async (loc: ReturnType<Page["locator"]>) => (await loc.first().boundingBox())!.y;
    const add = await y(page.getByRole("form", { name: "Add an item" }));
    const masters = await y(card(page, "High priority"));
    const projects = await y(card(page, "Pocket Pantry"));
    const grid = await y(page.getByRole("region", { name: "Done work" }));
    expect(add).toBeLessThan(masters);
    expect(masters).toBeLessThan(projects);
    expect(projects).toBeLessThan(grid);
  });

  test("a master card opens its page: Overdue, Today, then Upcoming and No date folded", async () => {
    await page.goto("/");
    await card(page, "High priority").click();
    await expect(page).toHaveURL(/\/today\/high$/);
    await expect(page.getByRole("heading", { level: 1, name: "High priority" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Today" })).toBeVisible();
    expect(await titleLinks(group(page, "Overdue"))).toEqual(["Fix duplicate items after syncing"]);
    expect(await titleLinks(group(page, "Today"))).toEqual(["Renew the domain"]);
    const upcoming = foldOf(page, "Upcoming");
    expect(await upcoming.evaluate((d) => (d as HTMLDetailsElement).open)).toBe(false);
    await expect(upcoming.locator("summary")).toContainText("1");
    await upcoming.locator("summary").click();
    await expect(upcoming.getByRole("listitem")).toHaveText([/Plan the summer release/]);
    // The sort switch shows with more than one item; no add box on a master page.
    await expect(page.getByRole("group", { name: "Order" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Add an item" })).toHaveCount(0);

    await page.goto("/today/rest");
    await expect(page.getByRole("heading", { level: 1, name: "Medium and low" })).toBeVisible();
    expect(await titleLinks(group(page, "Overdue"))).toEqual(["Print the pre-order cards"]);
    expect(await titleLinks(group(page, "Today"))).toEqual(["Send the beta build"]);
    const undated = foldOf(page, "No date");
    expect(await undated.evaluate((d) => (d as HTMLDetailsElement).open)).toBe(false);
    expect((await titleLinks(undated)).sort()).toEqual(["Add barcode scanning", LONG].sort());
  });

  test("a project card opens its page: project colour and name, Start here with reasons, two closed groups, add box preselected, no project chip (check 115)", async () => {
    await page.goto("/");
    await card(page, "Pocket Pantry").click();
    await expect(page).toHaveURL(/\/today\/project\/[0-9a-f-]{36}$/);
    const head = page.getByRole("heading", { level: 1, name: "Pocket Pantry" });
    await expect(head).toBeVisible();
    await expect(page.locator(".page-head .pc-dot[data-pc='blue']")).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Today");
    // Start here: the task that frees another comes first, then the overdue one, then the one
    // due today. Each says why. "Announce the release" waits, so it is not suggested.
    const start = group(page, "Start here");
    expect(await titleLinks(start)).toEqual(["Send the beta build", "Fix duplicate items after syncing", "Ship the new icon"]);
    await expect(start.locator(".tc-why")).toHaveText(["Frees 1 task · Due today", "Overdue · High priority", "Due today"]);
    await expect(group(page, "Also today")).toHaveCount(0);
    const holding = foldOf(page, "Holding others up");
    expect(await holding.evaluate((d) => (d as HTMLDetailsElement).open)).toBe(false);
    expect(await titleLinks(holding)).toEqual(["Send the beta build"]);
    // All open tasks is closed and lists every open item of the project: waiting, undated,
    // upcoming and the idea too.
    const all = foldOf(page, "All open tasks");
    expect(await all.evaluate((d) => (d as HTMLDetailsElement).open)).toBe(false);
    await expect(all.locator("summary")).toContainText("7");
    expect((await titleLinks(all)).sort()).toEqual(
      ["Add barcode scanning", "Announce the release", "Fix duplicate items after syncing", "Plan the summer release", "Send the beta build", "Ship the new icon", "Suggest recipes from leftovers"].sort(),
    );
    // The project chip is hidden; the add box has the project chosen.
    await expect(page.locator("a.proj")).toHaveCount(0);
    await expect(page.getByRole("form", { name: "Add an item" }).getByLabel("Project")).toHaveValue(await projectId(email, "Pocket Pantry"));
    await expect(start).not.toContainText("Plan the summer release");
    await expect(start).not.toContainText("Announce the release");
  });

  test("the No project card page lists loose items with the add box", async () => {
    await page.goto("/today/none");
    await expect(page.getByRole("heading", { level: 1, name: "No project" })).toBeVisible();
    expect(await titleLinks(group(page, "Today"))).toEqual(["Renew the domain"]);
    await expect(group(page, "Overdue")).toHaveCount(0);
    await expect(page.getByRole("form", { name: "Add an item" }).getByLabel("Project")).toHaveValue("");
  });

  test("bad card names, made-up ids and a missing project all show the same plain not-found page", async () => {
    const seen: string[] = [];
    for (const path of ["/today/everything", "/today/High", "/today/project", "/today/project/not-an-id", "/today/project/00000000-0000-4000-8000-000000000000", "/today/high/extra"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "Card not found" }), path).toBeVisible();
      await expect(page.getByRole("link", { name: "Back to Today" })).toHaveAttribute("href", "/");
      seen.push((await page.getByRole("main").innerText()).trim());
    }
    expect(new Set(seen).size).toBe(1);
    await page.getByRole("link", { name: "Back to Today" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  });

  test("keyboard: Tab reaches each card and shows a focus outline; Enter opens it", async () => {
    await page.goto("/");
    const targets = ["High priority", "Medium and low", "Pocket Pantry", "Crumb & Co.", "Quiet Garden", "No project"];
    for (const name of targets) {
      const link = card(page, name);
      for (let i = 0; i < 80; i++) {
        if (await link.evaluate((el) => el === document.activeElement)) break;
        await page.keyboard.press("Tab");
      }
      await expect(link, name).toBeFocused();
      const outline = await link.evaluate((el) => ({ style: getComputedStyle(el).outlineStyle, width: parseFloat(getComputedStyle(el).outlineWidth) }));
      expect(outline.style, name).not.toBe("none");
      expect(outline.width, name).toBeGreaterThanOrEqual(2);
    }
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "No project" })).toBeVisible();
  });

  test("no content-policy violations on Today or a card page", async () => {
    await watchPolicyViolations(page);
    for (const path of ["/", "/today/high", `/today/project/${await projectId(email, "Pocket Pantry")}`]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await violations(page), path).toEqual([]);
    }
  });

  for (const width of [390, 320]) {
    test(`phone ${width}px: one column, tap targets 44px, no sideways scroll, light and dark`, async ({ baseURL }) => {
      await page.setViewportSize({ width, height: 844 });
      const id = await projectId(email, "Quiet Garden");
      for (const theme of ["light", "dark"]) {
        await page.context().addCookies([{ name: "hq-theme", value: theme, url: String(baseURL) }]);
        for (const path of ["/", "/today/high", "/today/rest", `/today/project/${id}`]) {
          await page.goto(path);
          await page.waitForLoadState("networkidle");
          const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
          expect(scroll, `${theme} ${path}`).toBeLessThanOrEqual(width);
        }
        await page.goto("/");
        const cards = page.getByRole("region", { name: "Projects" }).getByRole("link");
        await expect(cards.first()).toBeVisible();
        const boxes = [] as { x: number; width: number; height: number }[];
        for (const c of await cards.all()) boxes.push((await c.boundingBox())!);
        for (const b of boxes) {
          expect(b.height).toBeGreaterThanOrEqual(44);
          expect(b.x).toBe(boxes[0].x);
        }
        for (const name of ["High priority", "Medium and low"]) expect((await card(page, name).boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await page.goto("/today/rest");
        await expect(foldOf(page, "No date").locator("summary")).toBeVisible();
        expect((await foldOf(page, "No date").locator("summary").boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      await page.context().clearCookies({ name: "hq-theme" });
      await page.setViewportSize({ width: 1440, height: 900 });
    });
  }

  test("ticking an item on a card page lowers that card's count on Today", async () => {
    await page.goto("/");
    await expect(card(page, "Crumb & Co.")).toHaveAttribute("aria-label", "Crumb & Co.: 1 overdue, 1 with no date");
    await card(page, "Crumb & Co.").click();
    await expect(page.getByRole("heading", { level: 1, name: "Crumb & Co." })).toBeVisible();
    await page.getByRole("checkbox", { name: "Done: Print the pre-order cards" }).check();
    await expect(page.getByRole("checkbox", { name: "Done: Print the pre-order cards" })).toHaveCount(0);
    await page.goto("/");
    await expect(card(page, "Crumb & Co.")).toHaveAttribute("aria-label", "Crumb & Co.: 1 with no date");
    await expect(card(page, "Medium and low")).toHaveAttribute("aria-label", "Medium and low: 1 needs you now, 2 more upcoming or undated");
    // It now sits in the folded "Done today" list.
    const done = page.locator("details.tc-done");
    await expect(done.locator("summary")).toContainText("1");
    await done.locator("summary").click();
    await expect(done.getByRole("link", { name: "Print the pre-order cards" })).toBeVisible();
    // The card order follows the new state: Crumb & Co. has only undated work now, so it moves behind Pocket Pantry and ties by creation order with Quiet Garden.
    const names = await page.getByRole("region", { name: "Projects" }).getByRole("link").locator(".tc-name").allTextContents();
    expect(names).toEqual(["Pocket Pantry", "Crumb & Co.", "Quiet Garden", "No project"]);
  });
});

test("another account's project id looks exactly like a made-up id", async ({ browser, baseURL }) => {
  const a = await newSession(browser, String(baseURL), "tcards-a");
  const b = await newSession(browser, String(baseURL), "tcards-b");
  try {
    seed(a.email, [{ name: "Secret Garden A", color: "pink" }], [{ title: "Private chore of A", project: "Secret Garden A", date: 0 }]);
    const aId = await projectId(a.email, "Secret Garden A");
    await a.page.goto(`/today/project/${aId}`);
    await expect(a.page.getByRole("heading", { level: 1, name: "Secret Garden A" })).toBeVisible();

    await b.page.goto(`/today/project/${aId}`);
    await expect(b.page.getByRole("heading", { level: 1, name: "Card not found" })).toBeVisible();
    const theirs = (await b.page.getByRole("main").innerText()).trim();
    await expect(b.page.getByText("Secret Garden A")).toHaveCount(0);
    await expect(b.page.getByText("Private chore of A")).toHaveCount(0);
    await b.page.goto("/today/project/00000000-0000-4000-8000-000000000000");
    expect((await b.page.getByRole("main").innerText()).trim()).toBe(theirs);
    // And B's Today has none of A's cards.
    await b.page.goto("/");
    await expect(b.page.getByText("Secret Garden A")).toHaveCount(0);
  } finally {
    await a.context.close();
    await b.context.close();
  }
});

test("with nothing overdue, due today or undated, Today says so in one calm line", async ({ browser, baseURL }) => {
  const s = await newSession(browser, String(baseURL), "tcards-empty");
  try {
    seed(s.email, [{ name: "Pocket Pantry", color: "blue" }], [{ title: "Plan the summer release", project: "Pocket Pantry", priority: "high", date: 6 }]);
    await s.page.goto("/");
    await expect(s.page.getByText("Nothing overdue, nothing due today and nothing undated.")).toBeVisible();
    await expect(s.page.getByRole("region", { name: "Projects" })).toHaveCount(0);
    // The master cards are still there, and the high one counts the upcoming item.
    await expect(card(s.page, "High priority")).toHaveAttribute("aria-label", "High priority: nothing needs you now, 1 more upcoming or undated");
    // With nothing needing you now it is a plain white tile, even when something is upcoming.
    await expect(card(s.page, "High priority")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(card(s.page, "Medium and low")).toHaveAttribute("aria-label", "Medium and low: nothing at this priority");
    await expect(card(s.page, "Medium and low")).toContainText("Nothing at this priority.");
  } finally {
    await s.context.close();
  }
});

test("the Projects list uses the same cards: every project, counts in words, next step, status words, opens the project page", async ({ browser, baseURL }) => {
  const s = await newSession(browser, String(baseURL), "tcards-list", { width: 1440, height: 900 });
  try {
    seed(
      s.email,
      [
        { name: "Pocket Pantry", color: "blue" },
        { name: "Empty Shell", color: "teal" },
        { name: "Sidecar", color: "violet", status: "paused" },
      ],
      [
        { title: "Fix duplicate items", project: "Pocket Pantry", priority: "high", date: -2 },
        { title: "Send the beta build", project: "Pocket Pantry", date: 0 },
        { title: "Ship the icon", project: "Pocket Pantry", date: 0 },
        { title: "Plan the summer release", project: "Pocket Pantry", date: 9 },
        { title: "Wire up the side panel", project: "Sidecar" },
      ],
    );
    const page = s.page;
    await page.goto("/projects");
    const list = page.getByRole("region", { name: "Projects" });
    await expect(page.getByRole("table")).toHaveCount(0);
    const pantry = list.getByRole("link", { name: /^Pocket Pantry:/ });
    await expect(pantry).toHaveAttribute("aria-label", "Pocket Pantry: 4 open, 1 overdue, 2 due today");
    await expect(pantry.locator(".tc-counts > span")).toHaveText(["4 open", "1 overdue", "2 today"]);
    await expect(pantry.locator(".tc-top")).toHaveText("Fix duplicate items");
    await expect(pantry).toHaveAttribute("data-pc", "blue");
    // The friendly look: how far along the project is, in words and as a bar. One of five is done.
    localSql(`insert into public.items (account_id, project_id, title, done_at) select account_id, id, 'Pick the name', now() from public.projects where account_id = ${owner(s.email)} and name = 'Pocket Pantry'`);
    await page.reload();
    await expect(pantry.locator(".tc-progress")).toContainText("1 of 5 done");
    await expect(pantry.locator(".tc-progress progress")).toHaveJSProperty("value", 1);
    await expect(pantry.locator(".tc-progress progress")).toHaveJSProperty("max", 5);
    // A project with no tasks has no bar.
    await expect(list.getByRole("link", { name: /^Empty Shell:/ }).locator(".tc-progress")).toHaveCount(0);
    const empty = list.getByRole("link", { name: /^Empty Shell:/ });
    await expect(empty).toHaveAttribute("aria-label", "Empty Shell: No open tasks");
    await expect(empty.locator(".tc-top")).toHaveCount(0);
    expect(await list.getByRole("link").locator(".tc-name").allTextContents()).toEqual(["Pocket Pantry", "Empty Shell"]);
    // Paused projects say so in words on the card.
    await page.goto("/projects?status=paused");
    const sidecar = page.getByRole("region", { name: "Projects" }).getByRole("link", { name: /^Sidecar/ });
    await expect(sidecar).toHaveAttribute("aria-label", "Sidecar (paused): 1 open, 1 with no date");
    await expect(sidecar).toContainText("Paused");
    // A card opens the project's own page.
    await page.goto("/projects");
    await pantry.click();
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1, name: "Pocket Pantry" })).toBeVisible();
    // Phone: one column, no sideways scroll.
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/projects");
      await expect(list.getByRole("link").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const c of await list.getByRole("link").all()) expect((await c.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  } finally {
    await s.context.close();
  }
});

// The friendly look: one "Do next" card at the top of Today names the most urgent task, with a
// button to start a focus round on it and one to mark it done.
test("Do next: the most urgent task, in words; Mark done moves it on; Start focus opens the timer on it", async ({ browser, baseURL }) => {
  const s = await newSession(browser, String(baseURL), "tcards-next");
  const page = s.page;
  try {
    // A new account has nothing to do next.
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Do next" })).toHaveCount(0);
    seed(s.email, PROJECTS, ITEMS);
    await page.goto("/");
    const next = page.getByRole("region", { name: "Do next" });
    await expect(next.getByRole("link", { name: "Fix duplicate items after syncing" })).toBeVisible();
    // Why it is first is said in words, never by colour alone; so are its project and priority.
    await expect(next.locator(".next-why")).toHaveText(/^Do next · overdue since /i);
    await expect(next).toContainText("Pocket Pantry");
    await expect(next).toContainText("High");
    // It comes before the add box and the cards, and it is the one filled tile.
    const box = (await next.boundingBox())!;
    expect(box.y).toBeLessThan((await page.getByRole("region", { name: "By priority" }).boundingBox())!.y);
    await expect(next).toHaveCSS("background-color", "rgb(255, 243, 196)");
    // Buttons are at least 40px tall on a computer.
    for (const name of ["Start focus", "Mark done"]) expect((await next.getByRole("button", { name: new RegExp(`^${name}`) }).boundingBox())!.height).toBeGreaterThanOrEqual(40);

    // Start focus opens the timer with this task chosen.
    await next.getByRole("button", { name: /^Start focus/ }).click();
    const timer = page.getByRole("region", { name: "Focus timer" });
    await expect(timer).toBeVisible();
    await expect(timer).toContainText("Fix duplicate items after syncing");

    // Mark done saves it, and the next most urgent task takes its place.
    await next.getByRole("button", { name: /^Mark done/ }).click();
    await expect(next.getByRole("link", { name: "Print the pre-order cards" })).toBeVisible();
    expect(sqlRows(`select count(*)::int as n from public.items where account_id = ${owner(s.email)} and title = 'Fix duplicate items after syncing' and done_at is not null`)[0].n).toBe(1);

    // Phone: the card fits, and its buttons are 44px tall.
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      await expect(next).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const b of await next.getByRole("button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // On a phone it is the first thing under the page's title, above the Daily tile.
      expect((await next.boundingBox())!.y).toBeLessThan((await page.getByRole("link", { name: /Daily/ }).first().boundingBox())!.y);
    }
  } finally {
    await s.context.close();
  }
});
