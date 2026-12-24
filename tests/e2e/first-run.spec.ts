import { expect, test } from "@playwright/test";
import { signInNewAccount } from "../support/session";

// Spec P3 and checks 2 and 100: a new account starts empty. The first-run screen asks for a
// project's name, then offers the optional step Connect GitHub. Spec P3's second optional step,
// Connect an agent, is held back until the agent connection works (plan slice 39), so it must
// not show anywhere yet.

test("a new account sees the first-run screen and nothing else", async ({ page }) => {
  await signInNewAccount(page, "first-run");

  await expect(page.getByText("You have no projects or items yet.")).toBeVisible();
  const steps = page.getByRole("list", { name: "Next steps" }).getByRole("listitem");
  await expect(steps).toHaveText([/Name a project/, /Connect GitHub/]);
});

test("naming a project leads to the optional step, which can be skipped", async ({ page }) => {
  await signInNewAccount(page, "first-run-name");
  await page.getByLabel("Project name").fill("Tide Charts");
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { level: 1, name: "Tide Charts is ready" })).toBeVisible();
  const steps = page.getByRole("list", { name: "Optional next step" });
  await expect(steps.getByRole("link", { name: "Connect GitHub" })).toHaveAttribute("href", "/settings/github");
  await expect(page.getByText(/agent/i)).toHaveCount(0);
  await page.getByRole("link", { name: "Skip to Today" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Your projects" }).getByRole("link", { name: "Tide Charts" })).toBeVisible();
});

test("connecting an agent is not offered anywhere until it works", async ({ page }) => {
  await signInNewAccount(page, "first-run-no-agent");
  await expect(page.getByText(/agent/i)).toHaveCount(0);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(page.getByText(/agent/i)).toHaveCount(0);
  expect((await page.request.get("/settings/agents")).status()).toBe(404);
});

test("an empty project name is refused in words and nothing is made", async ({ page }) => {
  await signInNewAccount(page, "first-run-empty");
  await page.getByLabel("Project name").fill("   ");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /name/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Welcome to Founder HQ" })).toBeVisible();
});

test("signing out ends the session", async ({ page }) => {
  await signInNewAccount(page, "sign-out");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
});
