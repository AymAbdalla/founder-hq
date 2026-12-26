import { localSql } from "../support/db";
import { FakeGitHub } from "../support/fake-github";

// Starts the one fake GitHub that the whole browser test run shares; returns its stop step.
// It also clears the count of demo starts in the local test database. HQ allows 60 new demo
// accounts an hour in total, each run starts several, and nothing else resets the count, so
// without this a few runs inside one hour fail every test that starts a demo. The cap itself
// is not changed; its own test is tests/integration/demo-accounts.test.ts.
export default async function globalSetup() {
  localSql("delete from private.demo_starts");
  const fake = new FakeGitHub();
  await fake.start();
  return () => fake.stop();
}
