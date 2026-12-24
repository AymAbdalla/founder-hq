import { expect, test, type Browser, type Page } from "@playwright/test";
import { localSql, sqlRows, sqlText } from "../support/db";
import { codeFrom, countEmailsTo, latestEmailTo, testEmail } from "../support/mail";
import { signInNewAccount } from "../support/session";

// Slice 38, fixes after the independent check: old sign-ins end when the password changes, a
// demo account can't add a provider, password lock-outs have their own words, small controls
// are big enough to tap on a phone, and changing a password in Settings asks who you are first.
// Passwords here are made up per run and are not anyone's.
const password = (label: string) => `${label}-${Math.random().toString(36).slice(2, 12)}-Zq7`;
const row = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
const newPage = async (browser: Browser) => (await browser.newContext()).newPage();

// One sign-in email a minute per address: move the earlier ones back in time.
function forgetRecentEmails(email: string) {
  localSql(`update private.sign_in_events set at = at - interval '2 minutes' where subject = encode(extensions.digest(lower(${sqlText(email)}), 'sha256'), 'hex')`);
  localSql(`update auth.users set confirmation_sent_at = confirmation_sent_at - interval '2 minutes', recovery_sent_at = recovery_sent_at - interval '2 minutes' where lower(email) = lower(${sqlText(email)})`);
}

async function signUpWithPassword(page: Page, email: string, value: string) {
  await page.goto("/sign-in/password");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(value);
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  await page.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await page.getByRole("button", { name: "Finish creating my account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Founder HQ" })).toBeVisible();
}

async function signInWithPassword(page: Page, email: string, value: string) {
  await page.goto("/sign-in/password");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(value);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

const projectsNamed = (name: string) => sqlRows(`select id from public.projects where name = ${sqlText(name)}`);

test("a browser signed in before a password reset is out at once: its pages and its changes are refused", async ({ browser }) => {
  const email = testEmail("old-session");
  const old = password("old");
  const owner = await newPage(browser);
  await signUpWithPassword(owner, email, old);

  // A second browser signs in with the same password, and has a form open.
  const other = await newPage(browser);
  await signInWithPassword(other, email, old);
  await expect(other).toHaveURL("http://localhost:3100/");
  const projectName = `Left open ${Math.random().toString(36).slice(2, 10)}`;
  await other.goto("/projects/new");
  await other.getByLabel("Name").fill(projectName);

  // The owner resets the password with an emailed code.
  await owner.getByRole("button", { name: "Sign out" }).first().click();
  forgetRecentEmails(email);
  const sentBefore = await countEmailsTo(email);
  await owner.goto("/sign-in/reset");
  await owner.getByLabel("Email").fill(email);
  await owner.getByRole("button", { name: "Email me a reset code" }).click();
  await expect.poll(() => countEmailsTo(email)).toBe(sentBefore + 1);
  await owner.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await owner.getByLabel("New password").fill(password("fresh"));
  await owner.getByRole("button", { name: "Set new password" }).click();
  await expect(owner).toHaveURL("http://localhost:3100/");

  // The other browser's change is refused, and its next page is the sign-in page.
  await other.getByRole("button", { name: "Create project" }).click();
  await other.waitForTimeout(1500);
  expect(projectsNamed(projectName)).toEqual([]);
  await other.goto("/projects");
  await expect(other).toHaveURL(/\/sign-in$/);
  // The owner's own browser is still in.
  await owner.goto("/projects");
  await expect(owner.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});

test("a demo account can't start adding a provider", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  const response = await page.request.get("/auth/github?link=1", { maxRedirects: 0 });
  expect(response.headers()["location"]).toMatch(/\/settings\/sign-in\?error=link$/);
  // The "Confirm it's you" step sends a demo account back to Settings the same way.
  await page.goto("/settings/sign-in/confirm?add=github");
  await expect(page).toHaveURL(/\/settings\/sign-in\?error=link$/);
  await expect(page.getByRole("alert").filter({ hasText: "That sign-in method couldn't be added." })).toBeVisible();
});

test("too many wrong passwords are refused in words about passwords, not codes", async ({ page }) => {
  const email = testEmail("pw-lockout");
  localSql(`insert into private.sign_in_events (kind, subject, at)
    select 'code_attempt', encode(extensions.digest(${sqlText(email)}, 'sha256'), 'hex'), now() - (n * interval '1 minute')
    from generate_series(1, 5) as n`);
  await signInWithPassword(page, email, password("guess"));
  await expect(page.getByRole("alert").filter({ hasText: "Too many tries. Wait 15 minutes, then try again." })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "code" })).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("every link and button on the sign-in pages is at least 44px tall", async ({ page }) => {
    for (const path of ["/sign-in", "/sign-in/password", "/sign-in/reset"]) {
      await page.goto(path);
      const controls = page.locator("main a:visible, main button:visible");
      const count = await controls.count();
      expect(count, path).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const box = await controls.nth(i).boundingBox();
        const label = `${path}: ${(await controls.nth(i).innerText()).trim()}`;
        expect(Math.round(box!.height), label).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test("the buttons under Settings, Sign-in methods are at least 44px tall", async ({ page }) => {
    await signInNewAccount(page, "tap-methods");
    await page.goto("/settings/sign-in");
    await expect(page.getByRole("heading", { level: 1, name: "Sign-in methods" })).toBeVisible();
    const controls = page.locator(".methods a:visible, .methods button:visible");
    const count = await controls.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const box = await controls.nth(i).boundingBox();
      expect(Math.round(box!.height), (await controls.nth(i).innerText()).trim()).toBeGreaterThanOrEqual(44);
    }
  });
});

const hasPassword = (email: string) =>
  sqlRows(`select exists (select 1 from private.account_passwords p where p.account_id = u.id) as set from auth.users u where lower(u.email) = lower(${sqlText(email)})`);

test("adding a password in Settings needs a fresh emailed code first", async ({ page }) => {
  const email = await signInNewAccount(page, "settings-code");
  const value = password("added");
  await page.goto("/settings/sign-in");
  // No way to type a new password before proving who you are.
  await expect(page.getByLabel("New password")).toHaveCount(0);
  forgetRecentEmails(email);
  const sentBefore = await countEmailsTo(email);
  await row(page, "Password").getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  await expect.poll(() => countEmailsTo(email)).toBe(sentBefore + 1);
  const code = codeFrom(await latestEmailTo(email));

  await page.getByLabel("6-digit code").fill(code === "000000" ? "111111" : "000000");
  await page.getByLabel("New password").fill(value);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That code is wrong or has expired." })).toBeVisible();
  expect(hasPassword(email)).toEqual([{ set: false }]);

  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Password saved." })).toBeVisible();
  await expect(row(page, "Password")).toContainText("On");
  // Still signed in here, and the password now signs in.
  await page.goto("/projects");
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).first().click();
  await signInWithPassword(page, email, value);
  await expect(page).toHaveURL("http://localhost:3100/");
});

test("changing a password in Settings needs the current one, and signs other browsers out", async ({ browser }) => {
  const email = testEmail("settings-current");
  const old = password("old");
  const fresh = password("fresh");
  const page = await newPage(browser);
  await signUpWithPassword(page, email, old);
  const other = await newPage(browser);
  await signInWithPassword(other, email, old);
  await expect(other).toHaveURL("http://localhost:3100/");

  await page.goto("/settings/sign-in");
  await page.getByLabel("Current password").fill(password("guess"));
  await page.getByLabel("New password").fill(fresh);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That isn't your current password." })).toBeVisible();

  await page.getByLabel("Current password").fill(old);
  await page.getByLabel("New password").fill(fresh);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Password saved." })).toBeVisible();

  await other.goto("/projects");
  await expect(other).toHaveURL(/\/sign-in$/);
  // Five tries per address per 15 minutes: this test has used them up, so move them back in time.
  localSql(`update private.sign_in_events set at = at - interval '20 minutes' where subject = encode(extensions.digest(lower(${sqlText(email)}), 'sha256'), 'hex')`);
  await signInWithPassword(other, email, old);
  await expect(other.getByRole("alert").filter({ hasText: "That email and password don't match." })).toBeVisible();
  await signInWithPassword(other, email, fresh);
  await expect(other).toHaveURL("http://localhost:3100/");
});

// Shown when the sign-in service fails or is too slow (the unit tests cover when that is).
test("the unavailable page says sign-in can't be checked, that nobody was signed out, and offers to try again", async ({ page }) => {
  await page.goto("/unavailable");
  await expect(page.getByRole("heading", { level: 1, name: "Sign-in is unavailable right now" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("You have not been signed out");
  await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/");
});
