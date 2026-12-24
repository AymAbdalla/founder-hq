import { expect, test } from "@playwright/test";

// Slice 38, spec P2 and check 95: one page for sign-up and login, in a fixed order.
test("the sign-in page offers GitHub, Claude, Google, an emailed code, a password and the demo, in that order", async ({ page }) => {
  await page.goto("/sign-in");
  const choices = page.getByRole("main").locator("a.btn, a.claude-button, a.quiet-link, button");
  await expect(choices).toHaveText(["Continue with GitHub", "Continue with Claude", "Continue with Google", "Email me a sign-in code", "Use a password instead", "Try the demo"]);
  await expect(page.getByRole("link", { name: "Continue with Claude" })).toHaveAttribute("href", "/auth/claude");
  await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveAttribute("href", "/auth/google");
});

test("the Claude button keeps the provider's own look: logo, 14px medium text, 40px tall, 8px corners", async ({ page }) => {
  await page.goto("/sign-in");
  const button = page.getByRole("link", { name: "Continue with Claude" });
  await expect(button.locator("svg[aria-hidden='true'] path")).toHaveCSS("fill", "rgb(217, 119, 87)");
  await expect(button).toHaveCSS("font-size", "14px");
  await expect(button).toHaveCSS("font-weight", "500");
  await expect(button).toHaveCSS("min-height", "40px");
  // The button's sizes are written as fractions of its text size, so the browser reports 8.00001px.
  expect(parseFloat(await button.evaluate((el) => getComputedStyle(el).borderTopLeftRadius))).toBeCloseTo(8, 3);
  expect(["rgb(255, 255, 255)", "rgb(20, 20, 19)"]).toContain(await button.evaluate((el) => getComputedStyle(el).backgroundColor));
});

test("a provider HQ doesn't know is not started", async ({ page }) => {
  const response = await page.request.get("/auth/facebook", { maxRedirects: 0 });
  expect(response.status()).toBe(404);
});
