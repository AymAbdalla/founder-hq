import type { Page } from "@playwright/test";

// A project's page keeps Pause, Archive and Delete in its More menu. Opens the menu if it is shut.
export async function openProjectMore(page: Page): Promise<void> {
  const more = page.locator("details.more");
  await more.locator("summary").waitFor();
  if ((await more.getAttribute("open")) === null) await more.locator("summary").click();
}
