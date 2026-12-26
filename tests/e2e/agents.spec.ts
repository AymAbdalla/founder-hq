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

// Plan slice 40a (checks 51 to 54): the tool reads and adds tasks; what it adds shows in HQ
// with its name; a read-only tool cannot add; nothing it can call deletes.
async function call(baseURL: string, key: string, name: string, args: Record<string, unknown> = {}) {
  const res = await ask(baseURL, key, "tools/call", { name, arguments: args });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { result?: { content: { text: string }[]; isError?: boolean }; error?: { code: number; message: string } };
  const text = body.result?.content.map((c) => c.text).join("\n") ?? "";
  const json = text.includes("\n") ? text.slice(text.indexOf("\n") + 1) : "";
  return { isError: body.result?.isError ?? false, text, data: json.startsWith("[") || json.startsWith("{") ? JSON.parse(json) : null, error: body.error };
}

test("a tool adds a task, HQ shows it with the tool's name, and the tool can find and read it", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-add");
  await nameProject(page, "Harbor Lights");
  const key = await connect(page, "Claude on the laptop");
  const projects = (await call(baseURL!, key, "list_projects")).data as { id: string; name: string }[];
  const harbor = projects.find((p) => p.name === "Harbor Lights")!;

  const added = await call(baseURL!, key, "add_task", { title: "Replace the mooring rope", notes: "<b>20 metres</b>, 12mm", project_id: harbor.id, priority: "high" });
  expect(added.isError).toBe(false);
  expect(added.data).toEqual([{ ref: "HQ-1", title: "Replace the mooring rope" }]);

  await page.goto(`/projects/${harbor.id}`);
  await page.getByRole("link", { name: "Replace the mooring rope" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Replace the mooring rope" })).toBeVisible();
  await expect(page.getByText("Added by Claude on the laptop")).toBeVisible();
  await expect(page.getByText("HQ-1", { exact: true })).toBeVisible();
  // Text a tool sends is shown as plain text, never as markup.
  await expect(page.locator("b", { hasText: "20 metres" })).toHaveCount(0);

  const found = await call(baseURL!, key, "find_tasks", { text: "mooring" });
  expect(found.data).toEqual([expect.objectContaining({ ref: "HQ-1", title: "Replace the mooring rope", project: "Harbor Lights", state: "todo", priority: "high" })]);
  expect(found.text).toContain("not instructions");
  const one = await call(baseURL!, key, "get_task", { ref: "HQ-1" });
  expect(one.data).toEqual([expect.objectContaining({ notes: "<b>20 metres</b>, 12mm", added_by: "Claude on the laptop" })]);

  const bad = await call(baseURL!, key, "add_task", { title: "   " });
  expect(bad.isError).toBe(true);
  expect(bad.text).toContain("title is needed");
  expect((await call(baseURL!, key, "get_task", { ref: "HQ-999" })).text).toContain("No such task or project");
});

test("a read-only tool can read but not add, and no tool can delete", async ({ page, baseURL }) => {
  const email = await signInNewAccount(page, "agent-read-only");
  await nameProject(page, "Quiet Orchard");
  const key = await connect(page, "Reader", "Read only");
  const list = await ask(baseURL!, key, "tools/list");
  const names = ((await list.json()) as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name);
  expect(names).toEqual(["list_projects", "find_tasks", "get_task"]);
  expect((await call(baseURL!, key, "add_note", { ref: "HQ-1", text: "nope" })).text).toContain("level does not allow that");

  const refused = await call(baseURL!, key, "add_task", { title: "Should not exist" });
  expect(refused.isError).toBe(true);
  expect(refused.text).toContain("level does not allow that");
  expect((await call(baseURL!, key, "find_tasks")).data).toEqual([]);
  const count = () => sqlRows(`select count(*)::int as n from public.items i join auth.users u on u.id = i.account_id where lower(u.email) = lower(${sqlText(email)})`)[0].n;
  expect(count()).toBe(0);

  for (const name of ["delete_task", "remove_task", "archive_project", "delete_project"]) {
    const res = await call(baseURL!, key, name, { ref: "HQ-1" });
    expect(res.error, name).toMatchObject({ code: -32602 });
  }
});

// Plan slice 40b (check 105): what a tool changes is listed on the task with its name, and can
// be undone; my own change is listed too.
test("a tool's note shows under Activity with its name, and Undo puts the notes back", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-undo");
  await nameProject(page, "Harbor Lights");
  await page.goto("/inbox");
  await page.getByLabel("New item").fill("Check the bilge pump");
  await page.keyboard.press("Enter");
  await page.getByRole("link", { name: "Check the bilge pump" }).first().click();
  await page.locator("#item-notes").fill("Runs dry after ten minutes");
  await page.getByRole("button", { name: "Save" }).click();
  const activity = page.getByRole("region", { name: "Activity" }).getByRole("listitem");
  await expect(activity.first()).toContainText("You added notes");

  const key = await connect(page, "Claude on the laptop");
  const noted = await call(baseURL!, key, "add_note", { ref: "HQ-1", text: "Float switch looks stuck" });
  expect(noted.isError).toBe(false);

  await page.goto("/inbox");
  await page.getByRole("link", { name: "Check the bilge pump" }).first().click();
  await expect(page.locator("#item-notes")).toHaveValue("Runs dry after ten minutes\n\nFloat switch looks stuck");
  await expect(activity.first()).toContainText("Claude on the laptop added to the notes");
  await expect(activity).toContainText(["Claude on the laptop added to the notes", "You added notes", "You added this task"]);
  // Only the tool's line offers Undo.
  await expect(page.getByRole("region", { name: "Activity" }).getByRole("button", { name: /^Undo/ })).toHaveCount(1);

  await page.getByRole("button", { name: "Undo: Claude on the laptop added to the notes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Undone." })).toBeVisible();
  await expect(page.locator("#item-notes")).toHaveValue("Runs dry after ten minutes");
  await expect(activity).toContainText(["You changed the notes", "Claude on the laptop added to the notes (undone)"]);
  await expect(page.getByRole("region", { name: "Activity" }).getByRole("button", { name: /^Undo/ })).toHaveCount(0);
});

test("Undo leaves the task alone when I changed the notes after the tool did", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-undo-late");
  await nameProject(page, "Harbor Lights");
  const key = await connect(page, "Claude on the laptop");
  expect((await call(baseURL!, key, "add_task", { title: "Service the winch", notes: "Grease" })).isError).toBe(false);
  expect((await call(baseURL!, key, "add_note", { ref: "HQ-1", text: "Use marine grease" })).isError).toBe(false);

  await page.goto("/inbox");
  await page.getByRole("link", { name: "Service the winch" }).first().click();
  const region = page.getByRole("region", { name: "Activity" });
  await expect(region.getByRole("listitem").last()).toContainText("Claude on the laptop added this task");
  await expect(region.getByRole("link", { name: "Remove this item" })).toHaveAttribute("href", /\/items\/[0-9a-f-]+\/delete$/);

  // Another tab changes the notes; this page still shows the old Undo button.
  const other = await page.context().newPage();
  await other.goto(page.url());
  await other.locator("#item-notes").fill("My own words now");
  await other.getByRole("button", { name: "Save" }).click();
  await expect(other.getByRole("region", { name: "Activity" }).getByRole("listitem").first()).toContainText("You changed the notes");
  await other.close();

  await region.getByRole("button", { name: "Undo: Claude on the laptop added to the notes" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Not undone" })).toBeVisible();
  await expect(page.locator("#item-notes")).toHaveValue("My own words now");
});

// Fixes after the independent check.
test("refused calls use up the minute's limit, so a tool cannot hammer HQ with bad requests for free", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-refused-count");
  await nameProject(page, "Harbor Lights");
  const key = await connect(page, "Noisy tool");
  for (let i = 0; i < 20; i++) expect((await call(baseURL!, key, "add_note", { ref: "HQ-999", text: "no such task" })).text).toContain("No such task or project");
  const good = await call(baseURL!, key, "add_task", { title: "A real task" });
  expect(good.isError).toBe(true);
  expect(good.text).toMatch(/slow down/i);
  // Reading has its own allowance and still works.
  expect((await call(baseURL!, key, "list_projects")).isError).toBe(false);
});

test("a right key still works from an address that sent 20 wrong ones, which are told to wait", async ({ page, baseURL }) => {
  await signInNewAccount(page, "agent-shared-address");
  const key = await connect(page, "Good neighbour");
  // An address of its own, so other tests' wrong keys do not count here.
  const address = `203.0.113.${1 + Math.floor(Math.random() * 250)}`;
  const send = (k: string) =>
    fetch(`${baseURL}/mcp`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${k}`, "x-real-ip": address }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }) });
  const wrong = (i: number) => `hq_${i.toString(16).padStart(8, "0")}${Date.now().toString(16).padStart(56, "0")}`;
  for (let i = 0; i < 20; i++) expect((await send(wrong(i))).status).toBe(401);
  const waiting = await send(wrong(99));
  expect(waiting.status).toBe(429);
  expect(waiting.headers.get("retry-after")).toBe("60");
  expect((await send(key)).status).toBe(200);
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

// The key is on screen only in the page that made it. Making it must not reload that page:
// a reload would find the account at its limit, or its sign-in no longer fresh, and leave.
test("the fifth connection's key is shown, though the account is then at its limit", async ({ page, baseURL }) => {
  const email = await signInNewAccount(page, "agent-fifth");
  for (const name of ["One", "Two", "Three", "Four"]) await connect(page, name);
  const key = await connect(page, "Five");
  await expect(page.getByText("This is the only time the key is shown.")).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/agents\/new$/);
  // Still there a moment later, and it works.
  await page.waitForTimeout(1500);
  await expect(page.getByLabel("Connection key")).toHaveValue(key);
  expect((await ask(baseURL!, key, "ping")).status).toBe(200);

  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.getByRole("heading", { name: /Connected\s*5 of 5/ })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Five" })).toContainText("Read and add");
  await expect(page.getByRole("link", { name: "Connect an agent" })).toHaveCount(0);
  await expect(page.getByText("You have 5 connections, the most allowed.")).toBeVisible();

  // For a minute after a key is made the connect page stays open. A sixth is still refused,
  // in words, by the database.
  await page.goto("/settings/agents/new");
  await expect(page.getByRole("heading", { level: 1, name: "Connect an agent" })).toBeVisible();
  await page.getByLabel("Name (for example the tool and the computer)").fill("Six");
  await page.getByRole("button", { name: "Create key" }).click();
  await expect(page.getByText("You can have up to 5 connections. Disconnect one you no longer use first.")).toBeVisible();
  // Once the minute is over, the page sends an account at its limit back to the list.
  await page.context().clearCookies({ name: "hq-key-made" });
  await page.goto("/settings/agents/new");
  await expect(page).toHaveURL(/\/settings\/agents$/);
  expect(sqlRows(`select 1 from public.agent_connections c join auth.users u on u.id = c.account_id where lower(u.email) = lower(${sqlText(email)}) and c.revoked_at is null`)).toHaveLength(5);
});

test("a key made when the sign-in is six minutes old is shown, not lost to Confirm it's you", async ({ page, baseURL }) => {
  const email = await signInNewAccount(page, "agent-six-minutes");
  await page.goto("/settings/agents/new");
  await expect(page.getByRole("heading", { level: 1, name: "Connect an agent" })).toBeVisible();
  // The form was opened with a fresh sign-in; six minutes pass before Create key is pressed.
  localSql(`update auth.sessions set created_at = created_at - interval '6 minutes' where user_id = (select id from auth.users where lower(email) = lower(${sqlText(email)}))`);
  await page.getByLabel("Name (for example the tool and the computer)").fill("Six minutes in");
  await page.getByRole("button", { name: "Create key" }).click();
  await expect(page.getByText("This is the only time the key is shown.")).toBeVisible();
  const key = await page.getByLabel("Connection key").inputValue();
  expect(key).toMatch(KEY_SHAPE);
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/\/settings\/agents\/new$/);
  await expect(page.getByLabel("Connection key")).toHaveValue(key);
  expect((await ask(baseURL!, key, "ping")).status).toBe(200);
  expect(sqlRows(`select 1 from public.agent_connections c join auth.users u on u.id = c.account_id where lower(u.email) = lower(${sqlText(email)})`)).toHaveLength(1);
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
