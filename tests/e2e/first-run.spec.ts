import { expect, test } from "@playwright/test";
import { signInNewAccount } from "../support/session";

// Spec P3 and checks 2 and 100: a new account starts empty. The first-run screen asks for a
// project's name, then offers the two optional steps, Connect GitHub and Connect an agent.

test("a new account sees the first-run screen and nothing else", async ({ page }) => {
  await signInNewAccount(page, "first-run");

  await expect(page.getByText("You have no projects or items yet.")).toBeVisible();
  const steps = page.getByRole("list", { name: "Next steps" }).getByRole("listitem");
  await expect(steps).toHaveText([/Name a project/, /Connect GitHub/, /Connect an agent \(optional\)/]);
});

test("naming a project leads to the optional steps, which can be skipped", async ({ page }) => {
  await signInNewAccount(page, "first-run-name");
  await page.getByLabel("Project name").fill("Tide Charts");
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { level: 1, name: "Tide Charts is ready" })).toBeVisible();
  const steps = page.getByRole("list", { name: "Optional next steps" });
  await expect(steps.getByRole("link", { name: "Connect GitHub" })).toHaveAttribute("href", "/settings/github");
  await expect(steps.getByRole("link", { name: "Connect an agent" })).toHaveAttribute("href", "/settings/agents");
  await page.getByRole("link", { name: "Skip to Today" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Your projects" }).getByRole("link", { name: "Tide Charts" })).toBeVisible();
});

test("Settings lists Agents, and the page opens", async ({ page }) => {
  await signInNewAccount(page, "first-run-agents");
  await page.goto("/settings");
  await page.getByRole("link", { name: "Agents" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Agents" })).toBeVisible();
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
