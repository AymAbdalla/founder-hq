import { expect, test } from "@playwright/test";
import { signInNewAccount } from "../support/session";

// Security rule S1: cookies set so other sites cannot use them. HQ also hides them from
// page scripts, since every sign-in call runs on the server.

test("sign-in cookies are hidden from scripts, same-site only, and HTTPS only", async ({ page, context }) => {
  await signInNewAccount(page, "cookies");

  const auth = (await context.cookies()).filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
  expect(auth.length, "at least one sign-in cookie").toBeGreaterThan(0);
  for (const cookie of auth) {
    expect(cookie.httpOnly, `${cookie.name} httpOnly`).toBe(true);
    expect(cookie.sameSite, `${cookie.name} sameSite`).toBe("Lax");
    expect(cookie.secure, `${cookie.name} secure`).toBe(true);
  }
  expect(await page.evaluate(() => document.cookie)).not.toContain("auth-token");
});

// Plan slice 25: the proxy no longer checks that a sign-in is genuine, so this proves the pages do.
test("a forged sign-in cookie lands on the sign-in page, on every page", async ({ page, context, baseURL }) => {
  const email = await signInNewAccount(page, "forged");
  const real = (await context.cookies()).filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const session = JSON.parse(Buffer.from(real.map((c) => c.value).join("").replace(/^base64-/, ""), "base64url").toString());
  // The same person's sign-in, with the claims changed and the old signature kept.
  const [head, body, signature] = session.access_token.split(".");
  const claims = JSON.parse(Buffer.from(body, "base64url").toString());
  claims.sub = "22222222-2222-4222-8222-222222222222";
  session.access_token = [head, Buffer.from(JSON.stringify(claims)).toString("base64url"), signature].join(".");
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const size = Math.ceil(value.length / real.length);
  await context.clearCookies();
  await context.addCookies(real.map((c, i) => ({ name: c.name, value: value.slice(i * size, (i + 1) * size), url: baseURL!, httpOnly: true, sameSite: "Lax" as const })));

  for (const path of ["/", "/inbox", "/projects", "/plans", "/everything", "/notifications", "/projects/new"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/sign-in$/);
    await expect(page.getByText(email)).toHaveCount(0);
  }
});
