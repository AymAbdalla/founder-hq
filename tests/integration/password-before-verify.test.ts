import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { anonymousClient } from "../support/accounts";
import { codeFrom, latestEmailTo, testEmail } from "../support/mail";

// Spec P2: accounts join only on a verified email. Supabase's own sign-up address is open to
// anyone with HQ's public key, and it accepts a password for an address before that address is
// verified. Without a guard, someone could plant a password on a stranger's address and wait
// for the stranger to verify it by signing in with an emailed code. The planted password must
// be thrown away at the moment the address is verified.
describe("a password planted before the email was verified", () => {
  it("does not work after the real owner verifies the address", async () => {
    const email = testEmail("planted");
    // Made up at run time; not anyone's password.
    const planted = randomBytes(12).toString("hex");
    const stranger = anonymousClient();
    const signUp = await stranger.auth.signUp({ email, password: planted });
    expect(signUp.error).toBeNull();
    expect(signUp.data.session).toBeNull();

    const owner = anonymousClient();
    const verified = await owner.auth.verifyOtp({ email, token: codeFrom(await latestEmailTo(email)), type: "email" });
    expect(verified.error).toBeNull();
    expect(verified.data.session).not.toBeNull();

    const attempt = await anonymousClient().auth.signInWithPassword({ email, password: planted });
    expect(attempt.data.session).toBeNull();
    expect(attempt.error?.code).toBe("invalid_credentials");
  });

  it("a password chosen after verifying still works", async () => {
    const email = testEmail("chosen");
    const chosen = randomBytes(12).toString("hex");
    const owner = anonymousClient();
    await owner.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    const verified = await owner.auth.verifyOtp({ email, token: codeFrom(await latestEmailTo(email)), type: "email" });
    expect(verified.error).toBeNull();
    expect((await owner.auth.updateUser({ password: chosen })).error).toBeNull();
    const attempt = await anonymousClient().auth.signInWithPassword({ email, password: chosen });
    expect(attempt.error).toBeNull();
    expect(attempt.data.session).not.toBeNull();
  });
});
