import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { newSignedInAccount } from "../support/accounts";
import { localSql, sqlRows, sqlText } from "../support/db";

// Plan slice 23: the database asks for HQ's public sign-in page every 4 minutes, so the
// hosted server does not go to sleep. Runs the real function in local Supabase against a
// small web server started here. Slice 24: when a wake function is set up, the job calls that
// instead, so the request can start near the visitors.
type Seen = { method?: string; url?: string; headers: IncomingMessage["headers"] };
const ADDRESS = "hq_notify_url";
const WAKE_ADDRESS = "hq_wake_url";
const WAKE_SECRET = "hq_wake_secret";
const NAMES = [ADDRESS, WAKE_ADDRESS, WAKE_SECRET];
let server: Server;
let port: number;
let seen: Seen[] = [];
let saved: (string | null)[] = [];

const stored = (name: string) => (sqlRows(`select decrypted_secret from vault.decrypted_secrets where name = '${name}'`)[0]?.decrypted_secret as string | undefined) ?? null;
function store(name: string, value: string | null) {
  localSql(`delete from vault.secrets where name = '${name}'`);
  if (value !== null) localSql(`select vault.create_secret(${sqlText(value)}, '${name}')`);
}
const runJob = () => sqlRows("select private.keep_pages_awake() as request")[0].request;

// The database's own scheduler would run the same job in the middle of a test, so it is paused
// while these tests run. Its schedule is read first.
let schedule: Record<string, unknown>[] = [];
const setJobActive = (active: boolean) => localSql(`select cron.alter_job(jobid, active := ${active}) from cron.job where jobname = 'hq-keep-awake'`);

beforeAll(async () => {
  schedule = sqlRows("select schedule, active from cron.job where jobname = 'hq-keep-awake'");
  setJobActive(false);
  saved = NAMES.map(stored);
  server = createServer((req, res) => {
    seen.push({ method: req.method, url: req.url, headers: req.headers });
    res.end("ok");
  });
  await new Promise<void>((ready) => server.listen(0, "0.0.0.0", ready));
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  NAMES.forEach((name, i) => store(name, saved[i]));
  setJobActive(true);
  server.close();
});

beforeEach(() => {
  seen = [];
});

describe("keep-awake job", () => {
  it("is scheduled every 4 minutes", () => {
    expect(schedule).toEqual([{ schedule: "*/4 * * * *", active: true }]);
  });

  it("does nothing while no address is stored", async () => {
    NAMES.forEach((name) => store(name, null));
    expect(runJob()).toBeNull();
    await new Promise((r) => setTimeout(r, 1500));
    expect(seen).toEqual([]);
  }, 40_000);

  it("asks once for the public sign-in page of the stored address, and sends no secret", async () => {
    store(ADDRESS, `http://host.docker.internal:${port}/api/notify`);
    expect(runJob()).not.toBeNull();
    await expect.poll(() => seen.length, { timeout: 8000 }).toBe(1);
    await new Promise((r) => setTimeout(r, 1500));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: "GET", url: "/sign-in" });
    expect(seen[0].headers.authorization).toBeUndefined();
    expect(seen[0].headers.cookie).toBeUndefined();
  }, 40_000);

  it("calls the wake function instead, with its secret, once that is set up", async () => {
    const secret = randomBytes(32).toString("hex");
    store(ADDRESS, `http://host.docker.internal:${port}/api/notify`);
    store(WAKE_ADDRESS, `http://host.docker.internal:${port}/functions/v1/keep-awake?forceFunctionRegion=us-east-1`);
    store(WAKE_SECRET, secret);
    expect(runJob()).not.toBeNull();
    await expect.poll(() => seen.length, { timeout: 8000 }).toBe(1);
    await new Promise((r) => setTimeout(r, 1500));
    expect(seen.map((s) => `${s.method} ${s.url}`)).toEqual(["POST /functions/v1/keep-awake?forceFunctionRegion=us-east-1"]);
    expect(seen[0].headers.authorization).toBe(`Bearer ${secret}`);
  }, 40_000);

  it("goes back to asking for the page directly when the wake function is only half set up", async () => {
    store(ADDRESS, `http://host.docker.internal:${port}/api/notify`);
    store(WAKE_ADDRESS, `http://host.docker.internal:${port}/functions/v1/keep-awake`);
    store(WAKE_SECRET, null);
    expect(runJob()).not.toBeNull();
    await expect.poll(() => seen.length, { timeout: 8000 }).toBe(1);
    expect(seen.map((s) => `${s.method} ${s.url}`)).toEqual(["GET /sign-in"]);
    expect(seen[0].headers.authorization).toBeUndefined();
  }, 40_000);

  // Guards: the private schema is not served by the API, and only the database's owner may run it.
  it("cannot be run by a signed-in account", async () => {
    const someone = await newSignedInAccount("keep-awake");
    expect((await someone.db.rpc("keep_pages_awake")).error?.code).toBe("PGRST202");
    expect((await someone.db.schema("private").rpc("keep_pages_awake")).error?.code).toBe("PGRST106");
    expect(
      sqlRows("select r as role, has_function_privilege(r, 'private.keep_pages_awake()', 'execute') as may from unnest(array['anon','authenticated','service_role']) r order by r"),
    ).toEqual([
      { role: "anon", may: false },
      { role: "authenticated", may: false },
      { role: "service_role", may: false },
    ]);
  });
});
