import { expect, test, type Page } from "@playwright/test";
import { signInNewAccount } from "../support/session";

// The agent screens in the current look (plan docs/plans/agent-connection-and-assign.md, "On the
// live version"): in each of the four themes, light and dark, every piece of text on the Agents
// page, the key shown once, the confirm box and a task's Activity list is readable (4.5 to 1
// against what is behind it), and nothing scrolls sideways on a computer, a tablet or a phone.
// Invented data only.
const SCHEMES = ["graphite", "ink", "forest", "berry"] as const;
const MODES = ["light", "dark"] as const;

// Each visible piece of text inside the page's main part, with its contrast against the nearest
// filled background behind it.
async function textContrasts(page: Page): Promise<{ text: string; ratio: number }[]> {
  return page.locator("main").evaluate((main) => {
    const channels = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 4).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const out: { text: string; ratio: number }[] = [];
    for (const el of main.querySelectorAll<HTMLElement>("*")) {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? "").join("").trim();
      const shown = el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el.value : own;
      if (!shown || el.closest(".sr-only") || !el.checkVisibility() || el.getBoundingClientRect().width === 0) continue;
      let bg = channels(getComputedStyle(document.body).backgroundColor).slice(0, 3);
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = channels(getComputedStyle(n).backgroundColor);
        if (c.length === 3 || (c.length === 4 && c[3] > 0.99)) {
          bg = c.slice(0, 3);
          break;
        }
      }
      const [a, b] = [lum(channels(getComputedStyle(el).color).slice(0, 3)), lum(bg)];
      out.push({ text: shown.slice(0, 40), ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) });
    }
    return out;
  });
}

async function expectReadable(page: Page, where: string) {
  const found = await textContrasts(page);
  expect(found.length, `${where}: text was found`).toBeGreaterThan(5);
  expect(found.filter((t) => t.ratio < 4.5).map((t) => `${t.text} (${t.ratio.toFixed(2)})`), `${where}: text under 4.5 to 1`).toEqual([]);
}

const noSidewaysScroll = async (page: Page, where: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${where}: scrolls sideways`).toBeLessThanOrEqual(0);

test("the agent screens are readable and fit in all four themes, light and dark", async ({ page, context, baseURL }) => {
  test.setTimeout(180_000);
  await signInNewAccount(page, "agents-look");
  await page.getByLabel("Project name").fill("Harbor Lights");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/welcome$/);

  const wear = (scheme: string, mode: string) =>
    context.addCookies([
      { name: "hq-scheme", value: scheme, url: baseURL! },
      { name: "hq-theme", value: mode, url: baseURL! },
    ]);

  // The key, shown once, in the first theme and the last, since it cannot be shown twice.
  const keys: string[] = [];
  for (const [scheme, mode, name] of [["graphite", "light", "The laptop"], ["berry", "dark", "The desk computer"]] as const) {
    await wear(scheme, mode);
    await page.goto("/settings/agents/new");
    await expect(page.locator("html")).toHaveAttribute("data-scheme", scheme);
    await expectReadable(page, `${scheme} ${mode} connect form`);
    await page.getByLabel("Name (for example the tool and the computer)").fill(name);
    await page.getByRole("button", { name: "Create key" }).click();
    keys.push(await page.getByLabel("Connection key").inputValue());
    await expectReadable(page, `${scheme} ${mode} key shown`);
    for (const width of [390, 800, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await noSidewaysScroll(page, `${scheme} ${mode} key shown at ${width}`);
    }
  }

  // A task added by the tool, so its page has an Activity list with a tool's line.
  const added = await fetch(`${baseURL}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${keys[0]}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "add_task", arguments: { title: "Order the lantern glass" } } }),
  });
  expect(added.status).toBe(200);
  await page.goto("/everything");
  await page.getByRole("link", { name: "Order the lantern glass" }).first().click();
  await expect(page.getByRole("region", { name: "Activity" })).toBeVisible();
  const task = page.url();

  for (const scheme of SCHEMES) {
    for (const mode of MODES) {
      await wear(scheme, mode);
      for (const width of [1280, 800, 390]) {
        await page.setViewportSize({ width, height: 900 });
        const where = `${scheme} ${mode} at ${width}`;

        await page.goto("/settings/agents");
        await expect(page.getByRole("heading", { level: 1, name: "Agents" })).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-scheme", scheme);
        await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
        await noSidewaysScroll(page, `${where}, Agents`);
        if (width === 1280) await expectReadable(page, `${where}, Agents`);

        await page.getByRole("link", { name: "Disconnect The laptop" }).click();
        await expect(page.getByRole("heading", { name: "Disconnect “The laptop”?" })).toBeVisible();
        await noSidewaysScroll(page, `${where}, confirm box`);
        if (width === 1280) await expectReadable(page, `${where}, confirm box`);

        await page.goto(task);
        const activity = page.getByRole("region", { name: "Activity" });
        await expect(activity).toContainText("The laptop added this task");
        await noSidewaysScroll(page, `${where}, task`);
        if (width === 1280) await expectReadable(page, `${where}, task`);
      }
    }
  }
});
