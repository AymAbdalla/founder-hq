import { describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount } from "../support/accounts";
import { countEmailsTo, latestEmailTo, testEmail } from "../support/mail";

// Spec P2: accounts join only on a verified email. Supabase's own account address lets any
// signed-in account ask to change its email to any address, and mails that address a link.
// One click by the address's owner would then hand their address to an account a stranger can
// still get into (an open session, or a password). HQ offers no email change, so the database
// refuses every one. The request fails and nothing is saved. Supabase sends its email before it
// saves, so a message can still reach the address; the link in it must do nothing.
async function followAnyLinkSentTo(address: string): Promise<void> {
  if ((await countEmailsTo(address)) === 0) return;
  const { text } = await latestEmailTo(address);
  const link = text.match(/https?:\/\/\S+type=email_change\S*/)?.[0];
  expect(link).toBeDefined();
  await fetch(link!, { redirect: "manual" });
}

describe("changing an account's email address", () => {
  it("is refused for a real account, and a link mailed to the address asked for does nothing", async () => {
    const stranger = await newSignedInAccount("stranger");
    const victim = testEmail("victim");
    const asked = await stranger.db.auth.updateUser({ email: victim });
    expect(asked.error).not.toBeNull();
    await followAnyLinkSentTo(victim);
    const { data } = await stranger.db.auth.getUser();
    expect(data.user?.email).toBe(stranger.email);
    expect(data.user?.new_email ?? "").toBe("");
  });

  it("is refused for a demo account, and a link mailed to the address asked for does nothing", async () => {
    const demo = anonymousClient();
    const started = await demo.auth.signInAnonymously();
    expect(started.error).toBeNull();
    const victim = testEmail("victim-demo");
    const asked = await demo.auth.updateUser({ email: victim });
    expect(asked.error).not.toBeNull();
    await followAnyLinkSentTo(victim);
    const { data } = await demo.auth.getUser();
    expect(data.user?.email ?? "").toBe("");
    expect(data.user?.new_email ?? "").toBe("");
    expect(data.user?.is_anonymous).toBe(true);
  });

  it("leaves signing up and signing in again with an emailed code working", async () => {
    const account = await newSignedInAccount("still-works");
    expect((await account.db.auth.getUser()).data.user?.email).toBe(account.email);
  });
});
