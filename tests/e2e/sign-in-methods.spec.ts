import { expect, test } from "@playwright/test";
import { testEmail } from "../support/mail";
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

test("adding a provider can't be started from another site", async ({ page }) => {
  await signInNewAccount(page, "methods-forged");
  const response = await page.request.get("/auth/github?link=1", { maxRedirects: 0, headers: { "sec-fetch-site": "cross-site" } });
  expect(response.headers()["location"]).toMatch(/\/settings\/sign-in\?error=link$/);
});
