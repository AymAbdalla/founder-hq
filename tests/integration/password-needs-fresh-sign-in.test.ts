import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount } from "../support/accounts";
import { localSql, sqlText } from "../support/db";

// HQ's Settings page asks for the current password or a fresh emailed code before it saves a
// password. Supabase's own account address asks for neither: any open sign-in can set one. So
// the database also refuses a new password unless the account signed in within the last ten
// minutes, which is what both of HQ's proofs do. A sign-in left open, or a copied one, can't.
// Passwords here are made up at run time and are not anyone's.
describe("setting a password straight at the sign-in service", () => {
  it("is refused for a sign-in older than ten minutes, and the password does not work", async () => {
    const account = await newSignedInAccount("stale-session");
    localSql(`update auth.sessions set created_at = created_at - interval '20 minutes' where user_id = ${sqlText(account.id)}`);
    const planted = randomBytes(12).toString("hex");
    const asked = await account.db.auth.updateUser({ password: planted });
    expect(asked.error).not.toBeNull();
    const attempt = await anonymousClient().auth.signInWithPassword({ email: account.email, password: planted });
    expect(attempt.data.session).toBeNull();
  });

  it("works right after signing in", async () => {
    const account = await newSignedInAccount("fresh-session");
    const chosen = randomBytes(12).toString("hex");
    expect((await account.db.auth.updateUser({ password: chosen })).error).toBeNull();
    const attempt = await anonymousClient().auth.signInWithPassword({ email: account.email, password: chosen });
    expect(attempt.data.session).not.toBeNull();
  });
});
