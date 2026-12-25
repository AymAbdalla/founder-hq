import { expect, test, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { codeFrom, latestEmailTo } from "../support/mail";
import { accessTokenOf, localSupabase, signInNewAccount } from "../support/session";

// Plan slice 39a (docs/plans/agent-connection-and-assign.md; spec P40 to P43): a person makes a
// connection key in Settings, sees it once, and a tool holding it can list that account's
// projects and nothing else. Disconnecting stops the key at once. The tool here is a scripted
// stand-in that speaks the same protocol as Claude; a real Claude app is checked in slice 39b.
const KEY_SHAPE = /^hq_[0-9a-f]{64}$/;

async function connect(page: Page, name: string, level?: "Read only"): Promise<string> {
  await page.goto("/settings/agents");
  await page.getByRole("link", { name: "Connect an agent" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Connect an agent" })).toBeVisible();
  await page.getByLabel("Name (for example the tool and the computer)").fill(name);
  if (level) await page.getByRole("radio", { name: new RegExp(`^${level}`) }).check();
  await page.getByRole("button", { name: "Create key" }).click();
  const key = await page.getByLabel("Connection key").inputValue();
  expect(key).toMatch(KEY_SHAPE);
  return key;
}

// One request the way a tool sends it: no cookies, only the key.
function ask(baseURL: string, key: string | null, method: string, params: unknown = {}) {
  return fetch(`${baseURL}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

async function projectsSeenBy(baseURL: string, key: string): Promise<string> {
  const res = await ask(baseURL, key, "tools/call", { name: "list_projects", arguments: {} });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { result: { content: { text: string }[]; isError?: boolean } };
  expect(body.result.isError ?? false).toBe(false);
  return body.result.content.map((c) => c.text).join("\n");
}

// Makes every sign-in of this account look 20 minutes old, and forgets its recent emails.
function ageSignIn(email: string) {
  localSql(`update auth.sessions set created_at = created_at - interval '20 minutes' where user_id = (select id from auth.users where lower(email) = lower(${sqlText(email)}))`);
  localSql(`update private.sign_in_events set at = at - interval '2 minutes' where subject = encode(extensions.digest(lower(${sqlText(email)}), 'sha256'), 'hex')`);
  localSql(`update auth.users set confirmation_sent_at = confirmation_sent_at - interval '2 minutes', recovery_sent_at = recovery_sent_at - interval '2 minutes' where lower(email) = lower(${sqlText(email)})`);
}

async function nameProject(page: Page, name: string) {
  await page.getByLabel("Project name").fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/welcome$/);
}

test("a key is made, shown once, and lets a tool list this account's projects only", async ({ page, browser, baseURL }) => {
  await signInNewAccount(page, "agent-connect");
  await nameProject(page, "Harbor Lights");
  await page.getByRole("link", { name: "Connect an agent" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Agents" })).toBeVisible();
  await expect(page.getByText("No tools connected.")).toBeVisible();

  const key = await connect(page, "Claude on the laptop");
  await expect(page.getByText("This is the only time the key is shown.")).toBeVisible();
  await expect(page.getByLabel("Address")).toHaveValue(`${baseURL}/mcp`);
  expect(await page.getByLabel("Command").inputValue()).toContain(`claude mcp add --transport http founder-hq ${baseURL}/mcp`);

  // HQ keeps only a one-way hash: the key itself is nowhere in the database.
  const kept = sqlRows(`select k.key_hash from private.agent_connection_keys k join public.agent_connections c on c.id = k.connection_id where c.label = 'Claude on the laptop' order by c.created_at desc limit 1`);
  expect(kept).toHaveLength(1);
  expect(String(kept[0].key_hash)).not.toContain(key.slice(3));

  await page.getByRole("link", { name: "Done" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Claude on the laptop" });
  await expect(row).toContainText("Claude · Read and add · never used");
  await expect(row).toContainText(/Key ends \w+ \d+, \d{4}/);
  await expect(page.getByText(key)).toHaveCount(0);
  expect(await page.content()).not.toContain(key);

  const seen = await projectsSeenBy(baseURL!, key);
  expect(seen).toContain("Harbor Lights");
  expect(seen).toContain("not instructions");

  // A second account's project is never in the first account's answer, and the other way round.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signInNewAccount(otherPage, "agent-connect-other");
  await nameProject(otherPage, "Quiet Orchard");
  const otherKey = await connect(otherPage, "Other tool");
  expect(await projectsSeenBy(baseURL!, key)).not.toContain("Quiet Orchard");
  const otherSeen = await projectsSeenBy(baseURL!, otherKey);
  expect(otherSeen).toContain("Quiet Orchard");
  expect(otherSeen).not.toContain("Harbor Lights");
  await other.close();

  await page.reload();
  await expect(row).toContainText(/last used .* · \d+ calls? today/);
});

test("the tool is told what it can do, and nothing it is offered can delete", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-tools");
  const key = await connect(page, "Tool list");
  const hello = await ask(baseURL!, key, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "stand-in", version: "1" } });
  expect(hello.status).toBe(200);
  expect(((await hello.json()) as { result: { protocolVersion: string; serverInfo: { name: string } } }).result).toMatchObject({ protocolVersion: "2025-06-18", serverInfo: { name: "founder-hq" } });
  const list = await ask(baseURL!, key, "tools/list");
  const names = ((await list.json()) as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name);
  expect(names).toContain("list_projects");
  expect(names.filter((n) => /delete|remove|archive/i.test(n))).toEqual([]);
});

test("disconnecting asks first, then the key is refused at once", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-disconnect");
  const key = await connect(page, "Soon gone");
  expect((await ask(baseURL!, key, "ping")).status).toBe(200);

  await page.goto("/settings/agents");
  await page.getByRole("link", { name: "Disconnect Soon gone" }).click();
  await expect(page.getByRole("heading", { name: "Disconnect “Soon gone”?" })).toBeVisible();
  await page.getByRole("link", { name: "Keep it" }).click();
  expect((await ask(baseURL!, key, "ping")).status).toBe(200);

  await page.getByRole("link", { name: "Disconnect Soon gone" }).click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Disconnected. That key no longer works." })).toBeVisible();
  await expect(page.getByText("No tools connected.")).toBeVisible();

  const after = await ask(baseURL!, key, "ping");
  expect(after.status).toBe(401);
  expect(await after.json()).toEqual({ error: "Not connected." });
});

test("replacing the key stops the old one and shows a new one once", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-replace");
  const first = await connect(page, "Replace me");
  await page.goto("/settings/agents");
  await page.getByRole("button", { name: "Replace the key of Replace me" }).click();
  const second = await page.getByLabel("Connection key").inputValue();
  expect(second).toMatch(KEY_SHAPE);
  expect(second).not.toBe(first);
  expect((await ask(baseURL!, first, "ping")).status).toBe(401);
  expect((await ask(baseURL!, second, "ping")).status).toBe(200);
});

test("a wrong, missing or changed key, and a sign-in token, are all refused", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-wrong");
  const key = await connect(page, "Careful");
  const flipped = key.slice(0, -1) + (key.endsWith("0") ? "1" : "0");
  for (const bad of [null, flipped, "hq_short", await accessTokenOf(page)]) {
    const res = await ask(baseURL!, bad, "tools/list");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Not connected." });
  }
  // A signed-in browser's cookies are no help either: /mcp reads only the key.
  expect((await page.request.post("/mcp", { data: { jsonrpc: "2.0", id: 1, method: "ping" } })).status()).toBe(401);
});

test("the key opens nothing at the database's or the sign-in service's own addresses", async ({ page }) => {
  await signInNewAccount(page, "agent-elsewhere");
  const key = await connect(page, "Only HQ");
  const { url, key: publicKey } = localSupabase();
  const tries: [string, Record<string, string>][] = [
    [`${url}/rest/v1/projects?select=name`, { apikey: publicKey, authorization: `Bearer ${key}` }],
    [`${url}/rest/v1/projects?select=name`, { apikey: key, authorization: `Bearer ${key}` }],
    [`${url}/rest/v1/agent_connections?select=label`, { apikey: publicKey, authorization: `Bearer ${key}` }],
    [`${url}/auth/v1/user`, { apikey: publicKey, authorization: `Bearer ${key}` }],
  ];
  for (const [address, headers] of tries) {
    const res = await fetch(address, { headers });
    expect([401, 403], `${address} answered ${res.status}`).toContain(res.status);
  }
});

test("a request from another website is refused before the key is looked at", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-cross-site");
  const key = await connect(page, "Cross site");
  const res = await fetch(`${baseURL}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}`, origin: "https://attacker.example", "sec-fetch-site": "cross-site" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
  });
  expect(res.status).toBe(403);
});

test("a sign-in that isn't fresh must confirm it's you before a key is made", async ({ page, baseURL }) => {
  const email = await signInNewAccount(page, "agent-proof");
  ageSignIn(email);
  await page.goto("/settings/agents/new");
  await expect(page.getByRole("heading", { level: 1, name: "Confirm it's you" })).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/sign-in\/confirm\?for=agent-new$/);
  expect(sqlRows(`select 1 from public.agent_connections c join auth.users u on u.id = c.account_id where lower(u.email) = lower(${sqlText(email)})`)).toHaveLength(0);

  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  await page.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.getByRole("link", { name: "Continue to connect an agent" }).click();
  await page.getByLabel("Name (for example the tool and the computer)").fill("After proof");
  await page.getByRole("button", { name: "Create key" }).click();
  const key = await page.getByLabel("Connection key").inputValue();
  expect((await ask(baseURL!, key, "ping")).status).toBe(200);
});

test("a read-only connection can be chosen, and its level is shown and can be changed", async ({ page }) => {
  await signInNewAccount(page, "agent-level");
  await connect(page, "Reader", "Read only");
  await page.goto("/settings/agents");
  const row = page.getByRole("listitem").filter({ hasText: "Reader" });
  await expect(row).toContainText("Read only");
  await row.getByLabel("What Reader may do", { exact: true }).selectOption({ label: "Read and add" });
  await row.getByRole("button", { name: "Save what Reader may do" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Reader" })).toContainText("Read and add");
});

test("leaving the connect page without pressing Create key connects nothing", async ({ page }) => {
  const email = await signInNewAccount(page, "agent-leave");
  await page.goto("/settings/agents/new");
  await page.getByLabel("Name (for example the tool and the computer)").fill("Never made");
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page.getByText("No tools connected.")).toBeVisible();
  expect(sqlRows(`select 1 from public.agent_connections c join auth.users u on u.id = c.account_id where lower(u.email) = lower(${sqlText(email)})`)).toHaveLength(0);
});

test("the demo account is told connecting isn't available and has no way to try", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await page.goto("/settings/agents");
  await expect(page.getByText("Connecting a tool isn't available in the demo.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Connect an agent" })).toHaveCount(0);
  await page.goto("/settings/agents/new");
  await expect(page).toHaveURL(/\/settings\/agents$/);
});

test("a visitor who isn't signed in is sent to sign in", async ({ page }) => {
  await page.goto("/settings/agents");
  await expect(page).toHaveURL(/\/sign-in/);
});
