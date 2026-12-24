import { expect, test, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { approveOnFakeGitHub } from "../support/fake-github";
import { codeFrom, countEmailsTo, latestEmailTo, testEmail } from "../support/mail";
import { accountsWithEmail, providerUser, signInWith } from "../support/providers";
import { accessTokenOf, localSupabase, signInNewAccount } from "../support/session";

// Slice 38, second round of fixes: adding a sign-in method needs the same proof as setting a
// password (the current password, or a code just emailed to the account's address). Without
// it, a sign-in left open or copied could add its own GitHub and keep the account for good.
const row = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

// Makes every sign-in of this account look 20 minutes old, and forgets its recent emails.
function ageSignIn(email: string) {
  localSql(`update auth.sessions set created_at = created_at - interval '20 minutes' where user_id = (select id from auth.users where lower(email) = lower(${sqlText(email)}))`);
  localSql(`update private.sign_in_events set at = at - interval '2 minutes' where subject = encode(extensions.digest(lower(${sqlText(email)}), 'sha256'), 'hex')`);
  localSql(`update auth.users set confirmation_sent_at = confirmation_sent_at - interval '2 minutes', recovery_sent_at = recovery_sent_at - interval '2 minutes' where lower(email) = lower(${sqlText(email)})`);
}

test("a sign-in older than ten minutes can't add its own GitHub straight at the sign-in service", async ({ page }) => {
  const email = await signInNewAccount(page, "direct-link");
  ageSignIn(email);
  const { url, key } = localSupabase();
  const headers = { apikey: key, authorization: `Bearer ${await accessTokenOf(page)}` };
  const start = await fetch(`${url}/auth/v1/user/identities/authorize?provider=github&redirect_to=${encodeURIComponent("http://localhost:3100/auth/callback")}&skip_http_redirect=true`, { headers });
  expect(start.status).toBe(200);
  const there = new URL(((await start.json()) as { url: string }).url);
  const back = new URL(there.searchParams.get("redirect_uri")!);
  back.searchParams.set("code", await approveOnFakeGitHub(providerUser(testEmail("intruder-own-address"), true)));
  back.searchParams.set("state", there.searchParams.get("state")!);
  await fetch(back, { redirect: "manual" });
  expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ providers: ["email"] })]);
});

test("Settings asks for an emailed code before adding a provider when the sign-in isn't fresh", async ({ page }) => {
  const email = await signInNewAccount(page, "add-with-code");
  ageSignIn(email);
  const refused = await page.request.get("/auth/github?link=1", { maxRedirects: 0 });
  expect(refused.headers()["location"]).toMatch(/\/settings\/sign-in\/confirm\?add=github$/);

  await page.goto("/settings/sign-in");
  await row(page, "GitHub").getByRole("link", { name: "Add GitHub" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Confirm it's you" })).toBeVisible();
  const sentBefore = await countEmailsTo(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  await expect.poll(() => countEmailsTo(email)).toBe(sentBefore + 1);
  const code = codeFrom(await latestEmailTo(email));
  await page.getByLabel("6-digit code").fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That code is wrong or has expired." })).toBeVisible();
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("link", { name: "Continue to GitHub" })).toHaveAttribute("href", "/auth/github?link=1");

  await signInWith(page, "github", providerUser(testEmail("add-other-address"), true), "/auth/github?link=1");
  await expect(page).toHaveURL(/\/settings\/sign-in(\?added=github)?$/);
  await expect(row(page, "GitHub")).toContainText("On");
  expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ providers: ["email", "github"] })]);
});

test("Settings takes the current password as proof before adding a provider", async ({ page }) => {
  const email = testEmail("add-with-password");
  const value = `proof-${Math.random().toString(36).slice(2, 12)}-Zq7`;
  await page.goto("/sign-in/password");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(value);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await page.getByRole("button", { name: "Finish creating my account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Founder HQ" })).toBeVisible();
  ageSignIn(email);

  await page.goto("/settings/sign-in/confirm?add=google");
  await page.getByLabel("Current password").fill("not-the-password-1");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That isn't your current password." })).toBeVisible();
  await page.getByLabel("Current password").fill(value);
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("link", { name: "Continue to Google" })).toHaveAttribute("href", "/auth/google?link=1");
});

test("a first sign-in with a provider, and joining on a verified matching email, need no proof", async ({ page, browser }) => {
  const email = await signInNewAccount(page, "join-no-proof");
  ageSignIn(email);
  // A different browser, not signed in: GitHub says it has verified the same address.
  const other = await (await browser.newContext()).newPage();
  await other.goto("/sign-in");
  await signInWith(other, "github", providerUser(email, true));
  await expect(other).toHaveURL("http://localhost:3100/");
  expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ providers: ["email", "github"] })]);
  expect(sqlRows(`select count(*)::int as n from auth.users where lower(email) = lower(${sqlText(email)})`)).toEqual([{ n: 1 }]);
});

// Found by the second recheck: with a sign-in only minutes old, someone could add their own
// GitHub straight at the sign-in service, remove the emailed-code method, and so move the
// account to their own address. The owner's next code sign-in then made a new, empty account.
test("a fresh sign-in can't move the account to its own address by adding a GitHub and removing the emailed code", async ({ page, browser }) => {
  const email = await signInNewAccount(page, "move-address");
  const [{ id: accountId }] = sqlRows(`select id from auth.users where lower(email) = lower(${sqlText(email)})`);
  const { url, key } = localSupabase();
  const headers = { apikey: key, authorization: `Bearer ${await accessTokenOf(page)}` };

  // Adds its own GitHub, with an address GitHub has verified. Allowed: the sign-in is fresh.
  const own = testEmail("move-address-intruder");
  const start = await fetch(`${url}/auth/v1/user/identities/authorize?provider=github&redirect_to=${encodeURIComponent("http://localhost:3100/auth/callback")}&skip_http_redirect=true`, { headers });
  const there = new URL(((await start.json()) as { url: string }).url);
  const back = new URL(there.searchParams.get("redirect_uri")!);
  back.searchParams.set("code", await approveOnFakeGitHub(providerUser(own, true)));
  back.searchParams.set("state", there.searchParams.get("state")!);
  await fetch(back, { redirect: "manual" });
  expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ providers: ["email", "github"] })]);

  // Removes the emailed-code method, straight at the sign-in service.
  const me = (await (await fetch(`${url}/auth/v1/user`, { headers })).json()) as { identities: { identity_id: string; provider: string }[] };
  const emailed = me.identities.find((i) => i.provider === "email")!;
  await fetch(`${url}/auth/v1/user/identities/${emailed.identity_id}`, { method: "DELETE", headers });

  // The account keeps its address, and the owner's code sign-in still opens that same account.
  expect(sqlRows(`select lower(email) as email from auth.users where id = ${sqlText(String(accountId))}`)).toEqual([{ email: email.toLowerCase() }]);
  expect(accountsWithEmail(own)).toEqual([]);
  localSql(`update private.sign_in_events set at = at - interval '2 minutes' where subject = encode(extensions.digest(lower(${sqlText(email)}), 'sha256'), 'hex')`);
  localSql(`update auth.users set confirmation_sent_at = confirmation_sent_at - interval '2 minutes', recovery_sent_at = recovery_sent_at - interval '2 minutes' where id = ${sqlText(String(accountId))}`);
  const owner = await (await browser.newContext()).newPage();
  const sentBefore = await countEmailsTo(email);
  await owner.goto("/sign-in");
  await owner.getByLabel("Email").fill(email);
  await owner.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect.poll(() => countEmailsTo(email)).toBe(sentBefore + 1);
  await owner.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await owner.getByRole("button", { name: "Sign in" }).click();
  await expect(owner).toHaveURL("http://localhost:3100/");
  expect(sqlRows(`select count(*)::int as n from auth.users where lower(email) = lower(${sqlText(email)})`)).toEqual([{ n: 1 }]);
});
