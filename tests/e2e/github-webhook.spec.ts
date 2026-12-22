import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { sqlRows, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Plan slice 30 and security rule S9: a merged pull request ticks the item it was for, only on a
// clear match; every refusal leaves items alone; each delivery is logged as plain text. Payloads,
// secrets and signatures are made here at run time. A real GitHub delivery is a manual run.

type Hook = { url: string; secret: string; id: string };

async function accountId(email: string): Promise<string> {
  return sqlRows(`select id from auth.users where email = ${sqlText(email)}`)[0].id as string;
}
function addItem(account: string, title: string, extra = ""): { id: string; ref: number } {
  const row = sqlRows(
    `insert into public.items (account_id, title${extra ? ", project_id" : ""}) values (${sqlText(account)}, ${sqlText(title)}${extra ? `, ${sqlText(extra)}` : ""}) returning id, ref_number`,
  )[0];
  return { id: row.id as string, ref: row.ref_number as number };
}
const itemState = (id: string) => sqlRows(`select state, done_at is not null as done from public.items where id = ${sqlText(id)}`)[0] as { state: string; done: boolean };

async function makeHook(page: Page, label = "demo-repo"): Promise<Hook> {
  await page.goto("/settings/github");
  await page.getByLabel("Name (for example the repository)").fill(label);
  await page.getByRole("button", { name: "Add a webhook" }).click();
  const url = await page.getByLabel("Payload URL").inputValue();
  const secret = await page.getByLabel("Secret", { exact: true }).inputValue();
  return { url, secret, id: url.split("/").pop()! };
}

const sign = (secret: string, body: string | Buffer) => "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
const mergedPr = (title: string, body = "", number = 41) =>
  JSON.stringify({ action: "closed", repository: { full_name: "acme/widgets" }, pull_request: { number, title, body, merged: true } });

async function deliver(
  request: APIRequestContext,
  hook: Hook,
  body: string | Buffer,
  opts: { event?: string; delivery?: string; signature?: string | null; secret?: string } = {},
) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-github-event": opts.event ?? "pull_request",
    "x-github-delivery": opts.delivery ?? randomUUID(),
  };
  const signature = opts.signature === undefined ? sign(opts.secret ?? hook.secret, body) : opts.signature;
  if (signature !== null) headers["x-hub-signature-256"] = signature;
  return request.post(hook.url, { headers, data: Buffer.from(body) });
}

const log = (page: Page) => page.getByRole("region", { name: "Recent deliveries" });

test("a merged pull request that names HQ-<n> ticks that item and the log says so", async ({ page, request }) => {
  const email = await signInNewAccount(page, "gh-ref");
  const account = await accountId(email);
  const target = addItem(account, "Write the launch notes");
  const other = addItem(account, "Unrelated chore");
  const hook = await makeHook(page);

  const res = await deliver(request, hook, mergedPr("Launch notes", `Closes hq-${target.ref}`));
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
  expect(itemState(target.id)).toEqual({ state: "done", done: true });
  expect(itemState(other.id).done).toBe(false);

  await page.reload();
  const entry = log(page).getByRole("listitem").first();
  await expect(entry).toContainText("Ticked “Write the launch notes”");
  await expect(entry).toContainText("#41");
  await expect(entry).toContainText("acme/widgets");
  // last delivery noted on the hook
  await expect(page.getByRole("region", { name: "Your webhooks" })).toContainText("last delivery");
});

test("a title-equal pull request ticks the one item; two equal titles tick nothing", async ({ page, request }) => {
  const email = await signInNewAccount(page, "gh-title");
  const account = await accountId(email);
  const one = addItem(account, "Add dark mode");
  const twinA = addItem(account, "Tidy the footer");
  const twinB = addItem(account, "tidy  the   FOOTER");
  const hook = await makeHook(page);

  expect((await deliver(request, hook, mergedPr("  add DARK mode "))).status()).toBe(200);
  expect(itemState(one.id).done).toBe(true);

  expect((await deliver(request, hook, mergedPr("Tidy the footer", "no reference here", 42))).status()).toBe(200);
  expect(itemState(twinA.id).done).toBe(false);
  expect(itemState(twinB.id).done).toBe(false);

  // A conventional-commit prefix is not stripped: this is not an exact match.
  expect((await deliver(request, hook, mergedPr("feat: Tidy the footer", "", 43))).status()).toBe(200);
  expect(itemState(twinA.id).done).toBe(false);

  await page.reload();
  const rows = log(page).getByRole("listitem");
  await expect(rows.filter({ hasText: "#42" })).toContainText("Two items have this title, so nothing was ticked");
  await expect(rows.filter({ hasText: "#43" })).toContainText("No clear match");
  await expect(rows.filter({ hasText: "#41" })).toContainText("Ticked “Add dark mode”");
});

test("closed without merging, other events and ping are ignored, and logged", async ({ page, request }) => {
  const email = await signInNewAccount(page, "gh-ignore");
  const account = await accountId(email);
  const item = addItem(account, "Keep me open");
  const hook = await makeHook(page);

  const notMerged = JSON.stringify({ action: "closed", pull_request: { number: 8, title: "Keep me open", body: "", merged: false } });
  expect((await deliver(request, hook, notMerged)).status()).toBe(200);
  const opened = JSON.stringify({ action: "opened", pull_request: { number: 9, title: "Keep me open", body: "", merged: false } });
  expect((await deliver(request, hook, opened)).status()).toBe(200);
  const stringMerged = JSON.stringify({ action: "closed", pull_request: { number: 10, title: "Keep me open", body: "", merged: "true" } });
  expect((await deliver(request, hook, stringMerged)).status()).toBe(200);
  expect((await deliver(request, hook, JSON.stringify({ zen: "Keep it logically awesome." }), { event: "ping" })).status()).toBe(200);
  const push = JSON.stringify({ ref: "refs/heads/main" });
  expect((await deliver(request, hook, push, { event: "push" })).status()).toBe(200);
  expect(itemState(item.id).done).toBe(false);

  await page.reload();
  const rows = log(page).getByRole("listitem");
  await expect(rows).toHaveCount(5);
  await expect(rows.filter({ hasText: "Ignored: GitHub's test message" })).toHaveCount(1);
  await expect(rows.filter({ hasText: "Ignored: not a merged pull request" })).toHaveCount(4);
});

test("a bad, missing or altered signature gets 401 and ticks nothing", async ({ page, request }) => {
  const email = await signInNewAccount(page, "gh-sig");
  const account = await accountId(email);
  const item = addItem(account, "Never tick me");
  const hook = await makeHook(page);
  const body = mergedPr("Never tick me", `HQ-${item.ref}`);

  expect((await deliver(request, hook, body, { secret: randomBytes(32).toString("hex") })).status()).toBe(401);
  expect((await deliver(request, hook, body, { signature: null })).status()).toBe(401);
  expect((await deliver(request, hook, body, { signature: sign(hook.secret, body).replace("sha256=", "") })).status()).toBe(401);
  expect((await deliver(request, hook, body, { signature: "sha256=abc" })).status()).toBe(401);
  const altered = mergedPr("Never tick me", `HQ-${item.ref} `);
  expect((await deliver(request, hook, altered, { signature: sign(hook.secret, body) })).status()).toBe(401);
  expect(itemState(item.id).done).toBe(false);

  await page.reload();
  await expect(log(page)).toContainText("Nothing has arrived from GitHub yet");
});

test("the same delivery id twice has no second effect", async ({ page, request }) => {
  const email = await signInNewAccount(page, "gh-replay");
  const account = await accountId(email);
  const item = addItem(account, "Replay target");
  const hook = await makeHook(page);
  const delivery = randomUUID();
  const body = mergedPr("x", `Closes HQ-${item.ref}`);

  expect(await (await deliver(request, hook, body, { delivery })).json()).toEqual({ ok: true });
  // Reopen the item; a replay of the same delivery must not tick it again.
  sqlRows(`update public.items set done_at = null where id = ${sqlText(item.id)} returning id`);
  const again = await deliver(request, hook, body, { delivery });
  expect(again.status()).toBe(200);
  expect(await again.json()).toEqual({ ok: true, note: "duplicate" });
  expect(itemState(item.id).done).toBe(false);
  expect(Number(sqlRows(`select count(*) as n from public.github_deliveries where hook_id = ${sqlText(hook.id)}`)[0].n)).toBe(1);

  // A new delivery id is a new delivery.
  await deliver(request, hook, body);
  expect(itemState(item.id).done).toBe(true);
});

test("size, method and address checks", async ({ page, request }) => {
  await signInNewAccount(page, "gh-size");
  const hook = await makeHook(page);
  const big = Buffer.alloc(1_100_000, 97);
  expect((await deliver(request, hook, big)).status()).toBe(413);
  expect((await request.get(hook.url)).status()).toBe(405);
  expect((await deliver(request, { ...hook, url: hook.url.replace(hook.id, randomUUID()) }, "{}")).status()).toBe(404);
  expect((await deliver(request, { ...hook, url: hook.url.replace(hook.id, "not-a-uuid") }, "{}")).status()).toBe(404);
  // GitHub sends no Origin or Sec-Fetch-Site header: the forged-request check lets it through
  // (every call above reached the route), and a browser-style cross-site call is still refused.
  const forged = await request.post(hook.url, { headers: { origin: "https://attacker.example", "sec-fetch-site": "cross-site" }, data: "{}" });
  expect(forged.status()).toBe(403);
});

test("a webhook of account A never ticks an item of account B, even with the same number or title", async ({ page, browser, request }) => {
  const emailA = await signInNewAccount(page, "gh-iso-a");
  const hookA = await makeHook(page);
  const itemA = addItem(await accountId(emailA), "Shared title");

  const second = await browser.newPage();
  const emailB = await signInNewAccount(second, "gh-iso-b");
  const itemB = addItem(await accountId(emailB), "Shared title");
  // Both accounts' first items are HQ-1, and both are titled the same.
  expect(itemA.ref).toBe(itemB.ref);

  await deliver(request, hookA, mergedPr("x", `Closes HQ-${itemB.ref}`));
  expect(itemState(itemA.id).done).toBe(true);
  expect(itemState(itemB.id).done).toBe(false);

  sqlRows(`update public.items set done_at = null where id = ${sqlText(itemA.id)} returning id`);
  await deliver(request, hookA, mergedPr("Shared title"));
  expect(itemState(itemA.id).done).toBe(true);
  expect(itemState(itemB.id).done).toBe(false);

  // B sees none of A's deliveries.
  await second.goto("/settings/github");
  await expect(second.getByText("Nothing has arrived from GitHub yet")).toBeVisible();
  await expect(second.getByText("acme/widgets")).toHaveCount(0);
  await second.close();
});

test("GitHub's text is shown as plain text and breaks nothing", async ({ page, request }) => {
  const violations: string[] = [];
  page.on("console", (m) => m.text().includes("Content Security Policy") && violations.push(m.text()));
  page.on("pageerror", (e) => violations.push(e.message));
  await signInNewAccount(page, "gh-xss");
  const hook = await makeHook(page, "<i>label</i>");
  const title = `<b>bold</b><script>window.__pwned=1</script><img src=x onerror="window.__pwned=1">`;
  await deliver(request, hook, mergedPr(title, "", 77));
  await page.reload();
  await expect(log(page)).toContainText(title);
  await expect(page.getByRole("region", { name: "Your webhooks" })).toContainText("<i>label</i>");
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  await expect(log(page).locator("b, script, img")).toHaveCount(0);
  expect(violations).toEqual([]);
});

test("deleting a webhook makes its address answer 404, after a confirmation", async ({ page, request }) => {
  await signInNewAccount(page, "gh-delete");
  const hook = await makeHook(page, "to-delete");
  expect((await deliver(request, hook, mergedPr("x"))).status()).toBe(200);

  await page.reload();
  await page.getByRole("link", { name: "Delete webhook to-delete" }).click();
  await expect(page.getByRole("heading", { name: "Delete the webhook “to-delete”?" })).toBeVisible();
  // Still there until confirmed.
  expect((await deliver(request, hook, mergedPr("y"))).status()).toBe(200);
  await page.getByRole("button", { name: "Delete webhook" }).click();
  await expect(page.getByText("No webhooks yet")).toBeVisible();
  expect((await deliver(request, hook, mergedPr("z"))).status()).toBe(404);
});

test("the secret is shown once and is not on the page after a reload; at most 10 hooks", async ({ page }) => {
  await signInNewAccount(page, "gh-once");
  const hook = await makeHook(page, "one");
  await expect(page.getByText("This is the only time the secret is shown.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy" })).toHaveCount(2);
  expect(page.url()).not.toContain(hook.secret);
  await page.reload();
  expect(await page.content()).not.toContain(hook.secret);
  await expect(page.getByLabel("Secret", { exact: true })).toHaveCount(0);
  expect((await page.context().cookies()).map((c) => c.value).join(" ")).not.toContain(hook.secret);

  for (let i = 2; i <= 10; i++) await makeHook(page, `r${i}`);
  await page.goto("/settings/github");
  await expect(page.getByText("You have 10 webhooks, the most allowed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a webhook" })).toHaveCount(0);
});

test("the page works by keyboard and without sideways scrolling at 390 and 320 pixels", async ({ page, request }) => {
  const email = await signInNewAccount(page, "gh-width");
  const account = await accountId(email);
  addItem(account, "Wide");
  const hook = await makeHook(page, "a-very-long-repository-name-".repeat(2) + "x");
  await deliver(request, hook, mergedPr("W".repeat(290) + " " + "unbroken".repeat(30), "", 123456));
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/settings/github");
    await expect(page.getByRole("heading", { level: 1, name: "GitHub pull requests" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `sideways scroll at ${width}px`).toBeLessThanOrEqual(0);
  }
  // Keyboard: reach the name field, type, submit with Enter.
  await page.getByLabel("Name (for example the repository)").focus();
  await page.keyboard.type("by-keyboard");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Payload URL")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  // Dark mode too.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.getByRole("heading", { level: 2, name: "How it works" })).toBeVisible();
});
