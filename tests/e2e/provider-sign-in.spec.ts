import { expect, test } from "@playwright/test";
import { testEmail } from "../support/mail";
import { accountsWithEmail, ownerOf, providerUser, signInWith, SUPABASE_NAME, type Provider } from "../support/providers";
import { signInNewAccount } from "../support/session";

// Slice 38, spec P2 and check 96: for the Claude and Google buttons, as for GitHub
// (github-sign-in-complete.spec.ts), a verified email that matches an existing account joins
// it and an unverified one never does. The tests' stand-in plays both providers.
const LABEL: Record<Provider, string> = { github: "GitHub", claude: "Claude", google: "Google" };

for (const provider of ["claude", "google"] as const) {
  test(`${LABEL[provider]}: a first sign-in comes back to HQ signed in`, async ({ page }) => {
    const email = testEmail(`${provider}-new`);
    await page.goto("/sign-in");
    await signInWith(page, provider, providerUser(email, true));
    await expect(page).toHaveURL("http://localhost:3100/");
    await expect(page.getByRole("heading", { name: "Welcome to Founder HQ" })).toBeVisible();
    expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ providers: [SUPABASE_NAME[provider]] })]);
  });

  test(`${LABEL[provider]}: a verified matching email joins the existing account`, async ({ browser }) => {
    const emailPage = await (await browser.newContext()).newPage();
    const email = await signInNewAccount(emailPage, `${provider}-join`);
    await emailPage.goto("/projects/new");
    await emailPage.getByLabel("Name").fill("Joined Proof");
    await emailPage.getByRole("button", { name: "Create project" }).click();
    await expect(emailPage.getByRole("heading", { level: 1, name: "Joined Proof" })).toBeVisible();

    const page = await (await browser.newContext()).newPage();
    const user = providerUser(email, true);
    await page.goto("/sign-in");
    await signInWith(page, provider, user);
    await expect(page.getByRole("navigation", { name: "Your projects" }).getByRole("link", { name: "Joined Proof" })).toBeVisible();
    const accounts = accountsWithEmail(email);
    expect(accounts).toEqual([expect.objectContaining({ providers: ["email", SUPABASE_NAME[provider]].sort() })]);
    expect(ownerOf(provider, user)).toEqual([{ user_id: accounts[0].id }]);
  });

  test(`${LABEL[provider]}: a matching email that is not verified never joins the existing account`, async ({ browser }) => {
    const emailPage = await (await browser.newContext()).newPage();
    const email = await signInNewAccount(emailPage, `${provider}-unverified`);
    await emailPage.goto("/projects/new");
    await emailPage.getByLabel("Name").fill("Mine Only");
    await emailPage.getByRole("button", { name: "Create project" }).click();
    await expect(emailPage.getByRole("heading", { level: 1, name: "Mine Only" })).toBeVisible();
    const before = accountsWithEmail(email);

    const page = await (await browser.newContext()).newPage();
    const user = providerUser(email, false);
    await page.goto("/sign-in");
    await signInWith(page, provider, user);
    await expect(page).toHaveURL(new RegExp(`^http://localhost:3100/sign-in\\?error=${provider}-email(#.*)?$`));
    const words = `${LABEL[provider]} says that email address isn't verified yet. Verify it there, then try again, or sign in with an emailed code.`;
    await expect(page.getByRole("alert").filter({ hasText: words })).toHaveText(words);
    await page.goto("/");
    await expect(page).toHaveURL(/\/sign-in$/);
    expect(accountsWithEmail(email)).toEqual([expect.objectContaining({ id: before[0].id, providers: ["email"] })]);
    const owner = ownerOf(provider, user);
    expect(owner).toHaveLength(1);
    expect(owner[0].user_id).not.toBe(before[0].id);
  });
}
