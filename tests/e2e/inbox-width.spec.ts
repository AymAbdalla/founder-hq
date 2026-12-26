import { expect, test } from "@playwright/test";
import { localSql, sqlText } from "../support/db";
import { signInNewAccount } from "../support/session";

// Between a phone and a full computer screen (a tablet held upright, a narrow window) an Inbox
// row holds a lot: the tick, the title, the priority, the date, the focus button and the
// "move to a project" form. The title must stay readable and the page must not scroll sideways.
// Invented data only.
test("Inbox rows keep a readable title and never scroll sideways from 761 to 1100 px wide", async ({ page }) => {
  const email = await signInNewAccount(page, "inbox-width");
  const own = `(select id from auth.users where email = ${sqlText(email)})`;
  localSql(`insert into public.projects (account_id, name, status) values (${own}, 'Crumb and Co. holiday pre-orders', 'active')`);
  const day = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  localSql(
    `insert into public.items (account_id, title, kind, priority, due_date) values ` +
      `(${own}, 'Ask a friend to proofread the sign-up page before it goes out', 'todo', 'medium', '${day}'), ` +
      `(${own}, 'Renew the domain', 'reminder', 'high', '${day}'), ` +
      `(${own}, 'Try a weekly digest', 'idea', null, null)`,
  );
  for (const width of [761, 780, 806, 830, 866, 900, 1000, 1001, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/inbox");
    const titles = page.locator(".rows .row a.title");
    await expect(titles).toHaveCount(3);
    // The list is sent hidden first and shown a moment later; measure only once it is on screen.
    await expect(titles.first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `sideways scroll at ${width}`).toBeLessThanOrEqual(width);
    // Measured in one step, so a redraw of the list cannot fall between finding and measuring.
    const boxes = await titles.evaluateAll((links) => links.map((link) => { const r = link.getBoundingClientRect(); return { width: r.width, height: r.height }; }));
    for (const box of boxes) {
      // Wide enough for words, and never one letter per line.
      expect(box.width, `title width at ${width}`).toBeGreaterThanOrEqual(160);
      expect(box.height, `title height at ${width}`).toBeLessThanOrEqual(70);
    }
    // The move form is still there and usable.
    await expect(page.getByRole("button", { name: "Move “Renew the domain”" })).toBeVisible();
  }
});
