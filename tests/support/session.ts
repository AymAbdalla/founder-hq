import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { codeFrom, latestEmailTo, testEmail } from "./mail";

// Signs a brand-new test account in through the real sign-in page. Returns its email.
export async function signInNewAccount(page: Page, label: string): Promise<string> {
  const email = testEmail(label);
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
  await page.getByLabel("6-digit code").fill(codeFrom(await latestEmailTo(email)));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Founder HQ" })).toBeVisible();
  return email;
}

// The signed-in browser's access token, read from its sign-in cookies. Lets a test call the
// sign-in service directly, the way someone holding a copied sign-in could.
export async function accessTokenOf(page: Page): Promise<string> {
  const cookies = (await page.context().cookies()).filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const session = JSON.parse(Buffer.from(cookies.map((c) => c.value).join("").replace(/^base64-/, ""), "base64url").toString());
  return session.access_token as string;
}

// Local Supabase's address and public key (the key is public by design; it is read at run time
// from the environment or the local settings file, never written into a test).
export function localSupabase(): { url: string; key: string } {
  const fromFile = (name: string) => readFileSync(".env.local", "utf8").match(new RegExp(`^${name}=(.*)$`, "m"))?.[1].trim().replace(/^"|"$/g, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? fromFile("NEXT_PUBLIC_SUPABASE_URL") ?? "http://127.0.0.1:54321";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? fromFile("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!key) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is not set; write .env.local from `npx supabase status -o env`.");
  return { url, key };
}
