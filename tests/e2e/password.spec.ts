import { expect, test, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { leakPassword } from "../support/fake-github";
import { codeFrom, countEmailsTo, latestEmailTo, testEmail } from "../support/mail";
import { signInNewAccount } from "../support/session";

// Slice 38, spec P2 and checks 97 and 98: an email and a password. At least 10 characters,
// checked against a list of leaked passwords (the tests' stand-in list), reset by emailed code.
// Passwords here are made up per run and are not anyone's.
const password = (label: string) => `${label}-${Math.random().toString(36).slice(2, 12)}-Zq7`;

async function openPassword(page: Page, email: string, value: string) {
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Use a password instead" }).click();
  await expect(page.getByRole("heading", { name: "Sign in with a password" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(value);
}

async function signUp(page: Page, email: string, value: string) {
  await openPassword(page, email, value);
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  await page.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await page.getByRole("button", { name: "Finish creating my account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Founder HQ" })).toBeVisible();
}

// HQ's own note that the account chose a password (Supabase's column can't tell: it holds a
// random hash for accounts that never chose one).
const hasPassword = (email: string) =>
  sqlRows(`select exists (select 1 from private.account_passwords p where p.account_id = u.id) as set from auth.users u where lower(u.email) = lower(${sqlText(email)})`);
const accountCount = (email: string) => sqlRows(`select count(*)::int as n from auth.users where lower(email) = lower(${sqlText(email)})`);
const hashOf = (email: string) => sqlRows(`select encrypted_password as hash from auth.users where lower(email) = lower(${sqlText(email)})`);

test("signing up with a password opens the account only after the emailed code, and the password then signs in", async ({ page }) => {
  const email = testEmail("pw-new");
  const value = password("first");
  await openPassword(page, email, value);
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  // Not signed in yet: the email is not verified.
  const other = await page.context().newPage();
  await other.goto("/");
  await expect(other).toHaveURL(/\/sign-in$/);
  await other.close();
  await page.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await page.getByRole("button", { name: "Finish creating my account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Founder HQ" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).first().click();
  await openPassword(page, email, value);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Founder HQ" })).toBeVisible();
});

test("a password under 10 characters and a leaked password are each refused in words, and nothing is sent", async ({ page }) => {
  const email = testEmail("pw-weak");
  await openPassword(page, email, "short-9ch");
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Use at least 10 characters." })).toBeVisible();

  const leaked = password("leaked");
  await leakPassword(leaked);
  await page.getByLabel("Password").fill(leaked);
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That password has appeared in a data leak" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(email);
  expect(await countEmailsTo(email)).toBe(0);
  expect(hasPassword(email)).toEqual([]);
});

test("a wrong password is refused without saying whether the account exists", async ({ page }) => {
  const email = testEmail("pw-wrong");
  await signUp(page, email, password("right"));
  await page.getByRole("button", { name: "Sign out" }).first().click();
  for (const address of [email, testEmail("pw-nobody")]) {
    await openPassword(page, address, password("wrong"));
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "That email and password don't match." })).toBeVisible();
  }
});

test("signing up with a password for an address that already has an account changes nothing on it without the emailed code", async ({ browser }) => {
  const ownerPage = await (await browser.newContext()).newPage();
  const email = await signInNewAccount(ownerPage, "pw-existing");
  localSql(`update private.sign_in_events set at = at - interval '2 minutes' where subject = encode(extensions.digest(lower(${sqlText(email)}), 'sha256'), 'hex')`);
  localSql(`update auth.users set confirmation_sent_at = confirmation_sent_at - interval '2 minutes' where lower(email) = lower(${sqlText(email)})`);

  const hashBefore = hashOf(email);
  const page = await (await browser.newContext()).newPage();
  const attempt = password("intruder");
  await openPassword(page, email, attempt);
  await page.getByRole("button", { name: "Create an account" }).click();
  // The page looks the same as for a new address, so it does not say the account exists.
  // The code goes to the owner's inbox; without it nothing is saved.
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Finish creating my account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That code is wrong or has expired." })).toBeVisible();
  expect(hasPassword(email)).toEqual([{ set: false }]);
  expect(hashOf(email)).toEqual(hashBefore);
  expect(accountCount(email)).toEqual([{ n: 1 }]);
  await openPassword(page, email, attempt);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That email and password don't match." })).toBeVisible();
});

test("a password typed for a new address does not sign in until the emailed code comes back", async ({ page }) => {
  const email = testEmail("pw-pending");
  const value = password("pending");
  await openPassword(page, email, value);
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  expect(hasPassword(email)).toEqual([{ set: false }]);
  await openPassword(page, email, value);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That email and password don't match." })).toBeVisible();
});

test("a forgotten password is reset by an emailed code; the old one stops working", async ({ page }) => {
  const email = testEmail("pw-reset");
  const old = password("old");
  const fresh = password("fresh");
  await signUp(page, email, old);
  await page.getByRole("button", { name: "Sign out" }).first().click();

  // One sign-in email a minute per address: move the sign-up email back in time.
  localSql(`update private.sign_in_events set at = at - interval '2 minutes' where subject = encode(extensions.digest(lower(${sqlText(email)}), 'sha256'), 'hex')`);
  localSql(`update auth.users set confirmation_sent_at = confirmation_sent_at - interval '2 minutes', recovery_sent_at = recovery_sent_at - interval '2 minutes' where lower(email) = lower(${sqlText(email)})`);

  await page.goto("/sign-in/password");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  const sentBefore = await countEmailsTo(email);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a reset code" }).click();
  await expect(page.getByText("If that address has an account, we sent it a code.")).toBeVisible();
  await expect.poll(() => countEmailsTo(email)).toBe(sentBefore + 1);
  await page.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await page.getByLabel("New password").fill("too-short");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Use at least 10 characters." })).toBeVisible();
  await page.getByLabel("New password").fill(fresh);
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page).toHaveURL("http://localhost:3100/");

  await page.getByRole("button", { name: "Sign out" }).first().click();
  await openPassword(page, email, old);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That email and password don't match." })).toBeVisible();
  await page.getByLabel("Password").fill(fresh);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:3100/");
});

test("asking for a reset code for an address with no account sends nothing and looks the same", async ({ page }) => {
  const email = testEmail("pw-reset-nobody");
  await page.goto("/sign-in/reset");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a reset code" }).click();
  await expect(page.getByText("If that address has an account, we sent it a code.")).toBeVisible();
  expect(await countEmailsTo(email)).toBe(0);
  expect(sqlRows(`select id from auth.users where lower(email) = lower(${sqlText(email)})`)).toEqual([]);
});
