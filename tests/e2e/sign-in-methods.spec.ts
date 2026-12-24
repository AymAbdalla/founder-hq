import { expect, test } from "@playwright/test";
import { localSql, sqlText } from "../support/db";
import { codeFrom, countEmailsTo, latestEmailTo, testEmail } from "../support/mail";
import { accountsWithEmail, providerUser, signInWith } from "../support/providers";
import { signInNewAccount } from "../support/session";

// Slice 38, spec P2 and check 99: Settings lists the ways this account can sign in, can add
// one, and never removes the last one.
const row = (page: import("@playwright/test").Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

test("settings lists the sign-in methods of an account made by emailed code", async ({ page }) => {
  const email = await signInNewAccount(page, "methods-list");
  await page.goto("/settings");
  await page.getByRole("link", { name: "Sign-in methods" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sign-in methods" })).toBeVisible();
  await expect(row(page, "Emailed code")).toContainText("On");
  await expect(row(page, "Emailed code")).toContainText(email);
  for (const name of ["Password", "GitHub", "Claude", "Google"]) await expect(row(page, name)).toContainText("Not added");
});

test("a password can be added in settings and then signs in", async ({ page }) => {
  const email = await signInNewAccount(page, "methods-password");
  const value = `added-${Math.random().toString(36).slice(2, 12)}-Zq7`;
  await page.goto("/settings/sign-in");
  // Setting a password first asks for a code emailed to the account's address. One sign-in
  // email a minute per address: move the sign-in email back in time.
  localSql(`update private.sign_in_events set at = at - interval '2 minutes' where subject = encode(extensions.digest(lower(${sqlText(email)}), 'sha256'), 'hex')`);
  localSql(`update auth.users set confirmation_sent_at = confirmation_sent_at - interval '2 minutes', recovery_sent_at = recovery_sent_at - interval '2 minutes' where lower(email) = lower(${sqlText(email)})`);
  const sentBefore = await countEmailsTo(email);
  await row(page, "Password").getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  await expect.poll(() => countEmailsTo(email)).toBe(sentBefore + 1);
  await page.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await page.getByLabel("New password").fill("too-short");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Use at least 10 characters." })).toBeVisible();
  await page.getByLabel("New password").fill(value);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Password saved." })).toBeVisible();
  await expect(row(page, "Password")).toContainText("On");

  await page.getByRole("button", { name: "Sign out" }).first().click();
  await page.goto("/sign-in/password");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(value);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:3100/");
});

test("a provider can be added, shows as on, and can be removed again", async ({ page }) => {
  const email = await signInNewAccount(page, "methods-add");
  await page.goto("/settings/sign-in");
  await expect(row(page, "GitHub").getByRole("link", { name: "Add GitHub" })).toHaveAttribute("href", "/auth/github?link=1");
  const user = providerUser(testEmail("methods-other-address"), true);
  await signInWith(page, "github", user, "/auth/github?link=1");
  await expect(page).toHaveURL(/\/settings\/sign-in(\?added=github)?$/);
  await expect(row(page, "GitHub")).toContainText("On");
  expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ providers: ["email", "github"] })]);

  await row(page, "GitHub").getByRole("button", { name: "Remove GitHub" }).click();
  await expect(row(page, "GitHub")).toContainText("Not added");
  expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ providers: ["email"] })]);
});

test("the only sign-in method can't be removed", async ({ page }) => {
  const email = testEmail("methods-last");
  await page.goto("/sign-in");
  await signInWith(page, "github", providerUser(email, true));
  await page.goto("/settings/sign-in");
  await expect(row(page, "GitHub")).toContainText("On");
  await row(page, "GitHub").getByRole("button", { name: "Remove GitHub" }).click();
  const words = "That is your only way to sign in. Add another one first.";
  await expect(page.getByRole("alert").filter({ hasText: words })).toBeVisible();
  expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ providers: ["github"] })]);
});

test("the method the account's email address comes from can't be removed while it is the only one with that address", async ({ page }) => {
  const email = testEmail("methods-address");
  await page.goto("/sign-in");
  await signInWith(page, "github", providerUser(email, true));
  await signInWith(page, "google", providerUser(testEmail("methods-second-address"), true), "/auth/google?link=1");
  await page.goto("/settings/sign-in");
  await expect(row(page, "Google")).toContainText("On");
  await row(page, "GitHub").getByRole("button", { name: "Remove GitHub" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "this account's email address comes from it, and an account's address can't change" })).toBeVisible();
  expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ providers: ["github", "gitlab"] })]);
  // The other one can still go.
  await row(page, "Google").getByRole("button", { name: "Remove Google" }).click();
  await expect(row(page, "Google")).toContainText("Not added");
});

test("adding a provider can't be started from another site", async ({ page }) => {
  await signInNewAccount(page, "methods-forged");
  const response = await page.request.get("/auth/github?link=1", { maxRedirects: 0, headers: { "sec-fetch-site": "cross-site" } });
  expect(response.headers()["location"]).toMatch(/\/settings\/sign-in\?error=link$/);
});
