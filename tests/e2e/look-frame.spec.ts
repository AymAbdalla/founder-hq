import { expect, test, type Page } from "@playwright/test";
import { signInNewAccount } from "../support/session";

// Plan step 2b: the app frame (side rail on a computer, top bar and bottom tabs on a
// phone), light and dark mode and the colour themes (both chosen in Settings), and the placeholder views.

const VIEWS = [
  { path: "/", name: "Today" },
  { path: "/board", name: "Board" },
  { path: "/calendar", name: "Calendar" },
  { path: "/daily", name: "Daily" },
  { path: "/achievements", name: "Achievements" },
  { path: "/notes", name: "Scratch pad" },
  { path: "/stats", name: "Stats" },
  { path: "/inbox", name: "Inbox" },
  { path: "/projects", name: "Projects" },
  { path: "/plans", name: "Plans" },
  { path: "/everything", name: "Everything" },
];
// Views still waiting for their plan step. Projects was built in slice 5, Inbox in slice 6,
// Everything in slice 8.
const PLACEHOLDERS = VIEWS.filter((v) => v.path === "/plans");
const SIGNED_IN_ONLY = VIEWS.slice(1);
// A phone keeps five tabs. Board and Calendar are reached from the switch at the top of Today
// (plan slice 26), Daily and Achievements from their cards there; the Today tab stays marked
// while one of them is open. The scratch pad is reached from the Note button on every page.
// Stats is reached from a link on Today.
const TABS = VIEWS.filter((v) => !["/board", "/calendar", "/daily", "/achievements", "/notes", "/stats"].includes(v.path));
const DARK_GROUND = "rgb(18, 19, 21)";
const LIGHT_GROUND = "rgb(245, 245, 242)";
const railColor = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector(".rail") as HTMLElement).backgroundColor);

async function watchPolicyViolations(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = seen;
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("desktop: the main menu has eleven links and marks the current page", async ({ page }) => {
  await signInNewAccount(page, "frame-nav");
  for (const view of VIEWS) {
    await page.goto(view.path);
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link")).toHaveText(VIEWS.map((v) => v.name));
    for (const v of VIEWS) await expect(nav.getByRole("link", { name: v.name })).toHaveAttribute("href", v.path);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(nav.getByRole("link", { name: view.name })).toHaveAttribute("aria-current", "page");
  }
});

test("the placeholder pages have a title and say which step brings them", async ({ page }) => {
  await signInNewAccount(page, "frame-placeholders");
  const steps: Record<string, RegExp> = {
    "/plans": /step 12/,
  };
  for (const view of PLACEHOLDERS) {
    await page.goto(view.path);
    await expect(page.getByRole("heading", { level: 1, name: view.name })).toBeVisible();
    await expect(page.getByRole("main")).toContainText(steps[view.path]);
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  }
});

test("signed-out visits to the placeholder pages go to sign-in", async ({ page }) => {
  for (const view of SIGNED_IN_ONLY) {
    await page.goto(view.path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});

test("phone: bottom tabs show, the side rail is hidden, and nothing scrolls sideways", async ({ page }) => {
  await signInNewAccount(page, "frame-phone");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const tabs = page.getByRole("navigation", { name: "Main" });
  await expect(tabs.getByRole("link")).toHaveText(TABS.map((v) => v.name));
  const box = await tabs.boundingBox();
  // Look D: the bar floats just above the bottom edge instead of touching it.
  expect(box!.y + box!.height, "tab bar sits near the bottom edge").toBeGreaterThan(844 - 24);
  expect(box!.y + box!.height, "tab bar floats clear of the bottom edge").toBeLessThan(844);
  // Only one menu is visible at a time, so the rail's menu is not in the page for a reader.
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(1);

  for (const path of [...VIEWS.map((v) => v.path), "/sign-in"]) {
    if (path === "/sign-in") await page.context().clearCookies();
    await page.goto(path);
    const [scrollWidth, innerWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(scrollWidth, `${path} scrolls sideways`).toBeLessThanOrEqual(innerWidth);
  }
});

test.describe("dark mode follows the device", () => {
  test.use({ colorScheme: "dark" });
  test("the page background is the dark token", async ({ page }) => {
    await page.goto("/sign-in");
    expect(await background(page)).toBe(DARK_GROUND);
  });
});

test.describe("dark device", () => {
  test.use({ colorScheme: "dark" });
  test("signed in, the page follows the device until Settings says light", async ({ page }) => {
    await signInNewAccount(page, "frame-theme-dark");
    await page.goto("/settings");
    const mode = page.getByRole("group", { name: "Light or dark" });
    await expect(mode.getByRole("radio", { name: "Follow my device" })).toBeChecked();
    expect(await background(page)).toBe(DARK_GROUND);
    await mode.getByRole("radio", { name: "Light", exact: true }).check();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await background(page)).toBe(LIGHT_GROUND);
    await page.reload();
    await expect(mode.getByRole("radio", { name: "Light", exact: true })).toBeChecked();
    expect(await background(page)).toBe(LIGHT_GROUND);
  });
});

test.describe("light device", () => {
  test.use({ colorScheme: "light" });

  test("Settings: dark can be chosen and survives a reload; Follow my device hands the choice back", async ({ page }) => {
    await signInNewAccount(page, "frame-theme");
    await page.goto("/settings");
    const mode = page.getByRole("group", { name: "Light or dark" });
    await expect(mode.getByRole("radio")).toHaveCount(3);
    await expect(mode.getByRole("radio", { name: "Follow my device" })).toBeChecked();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(await background(page)).toBe(LIGHT_GROUND);

    await mode.getByRole("radio", { name: "Dark", exact: true }).check();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await background(page)).toBe(DARK_GROUND);

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(mode.getByRole("radio", { name: "Dark", exact: true })).toBeChecked();
    expect(await background(page)).toBe(DARK_GROUND);

    await mode.getByRole("radio", { name: "Follow my device" }).check();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(await background(page)).toBe(LIGHT_GROUND);
    await page.reload();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    await expect(mode.getByRole("radio", { name: "Follow my device" })).toBeChecked();
  });

  test("Settings: four themes, Graphite and yellow unless another is chosen; the choice shows at once and survives a reload", async ({ page }) => {
    await signInNewAccount(page, "frame-scheme");
    await page.goto("/settings");
    const themes = page.getByRole("group", { name: "Theme" });
    await expect(themes.getByRole("radio")).toHaveCount(4);
    for (const name of ["Graphite and yellow", "Paper and ink", "Forest and amber", "Berry"]) await expect(themes.getByRole("radio", { name })).toBeVisible();
    await expect(themes.getByRole("radio", { name: "Graphite and yellow" })).toBeChecked();
    expect(await railColor(page)).toBe("rgb(235, 235, 230)");

    await themes.getByRole("radio", { name: "Forest and amber" }).check();
    await expect(page.locator("html")).toHaveAttribute("data-scheme", "forest");
    expect(await railColor(page)).toBe("rgb(20, 52, 43)");
    await page.reload();
    await expect(themes.getByRole("radio", { name: "Forest and amber" })).toBeChecked();
    expect(await railColor(page)).toBe("rgb(20, 52, 43)");
    // The theme and the light or dark choice are separate: dark Forest is still Forest.
    await page.getByRole("group", { name: "Light or dark" }).getByRole("radio", { name: "Dark", exact: true }).check();
    await expect(page.locator("html")).toHaveAttribute("data-scheme", "forest");
    expect(await railColor(page)).toBe("rgb(10, 17, 14)");
    await page.goto("/");
    expect(await railColor(page)).toBe("rgb(10, 17, 14)");
  });

  test("a light or dark choice made before Settings held it is kept", async ({ page, baseURL }) => {
    await signInNewAccount(page, "frame-theme-kept");
    await page.context().addCookies([{ name: "hq-theme", value: "dark", url: String(baseURL) }]);
    await page.goto("/settings");
    await expect(page.getByRole("group", { name: "Light or dark" }).getByRole("radio", { name: "Dark", exact: true })).toBeChecked();
    expect(await background(page)).toBe(DARK_GROUND);
  });

  test("the side menu and the phone's top bar hold no light or dark button", async ({ page }) => {
    await signInNewAccount(page, "frame-no-switch");
    await page.goto("/inbox");
    await expect(page.getByRole("link", { name: "Settings" }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /light and dark|dark mode|light mode/i })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("button", { name: /light and dark|dark mode|light mode/i })).toHaveCount(0);
  });
});

test("keyboard: Tab reaches the menu links and the focused link shows an outline", async ({ page }) => {
  await signInNewAccount(page, "frame-keys");
  await page.goto("/inbox");
  const nav = page.getByRole("navigation", { name: "Main" });
  const reached = new Set<string>();
  for (let i = 0; i < 14 && reached.size < VIEWS.length; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const s = getComputedStyle(el);
      return { text: el.textContent?.trim() ?? "", inNav: !!el.closest("nav"), outline: `${s.outlineStyle} ${parseFloat(s.outlineWidth)}` };
    });
    if (info.inNav) {
      reached.add(info.text);
      expect(info.outline, `${info.text} focus outline`).toMatch(/^solid [1-9]/);
    }
  }
  expect([...reached].sort()).toEqual(VIEWS.map((v) => v.name).sort());
  await expect(nav.getByRole("link", { name: "Inbox" })).toBeVisible();
});

test("the frame pages run under the content policy without violations", async ({ page }) => {
  await signInNewAccount(page, "frame-csp");
  for (const view of VIEWS) {
    await watchPolicyViolations(page);
    await page.goto(view.path);
    await page.waitForLoadState("networkidle");
    expect(await violations(page), `${view.path} violations`).toEqual([]);
  }
  // Choosing a theme and dark in Settings must not need an inline script or style.
  await watchPolicyViolations(page);
  await page.goto("/settings");
  await page.getByRole("group", { name: "Theme" }).getByRole("radio", { name: "Berry" }).check();
  await page.getByRole("group", { name: "Light or dark" }).getByRole("radio", { name: "Dark", exact: true }).check();
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "berry");
  expect(await violations(page), "/settings violations").toEqual([]);
  await page.context().clearCookies();
  await watchPolicyViolations(page);
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  expect(await violations(page)).toEqual([]);
});
