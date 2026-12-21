import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { newSignedInAccount } from "../support/accounts";
import { localSql, sqlRows, sqlText } from "../support/db";

// Plan slice 23: the database asks for HQ's public sign-in page every 4 minutes, so the
// hosted server does not go to sleep. Runs the real function in local Supabase against a
// small web server started here.
type Seen = { method?: string; url?: string; headers: IncomingMessage["headers"] };
const ADDRESS = "hq_notify_url";
let server: Server;
let port: number;
let seen: Seen[] = [];
let saved: string | null = null;

const storedAddress = () => sqlRows(`select decrypted_secret from vault.decrypted_secrets where name = '${ADDRESS}'`)[0]?.decrypted_secret as string | undefined;
function storeAddress(value: string | null) {
  localSql(`delete from vault.secrets where name = '${ADDRESS}'`);
  if (value !== null) localSql(`select vault.create_secret(${sqlText(value)}, '${ADDRESS}')`);
}
const runJob = () => sqlRows("select private.keep_pages_awake() as request")[0].request;

// The database's own scheduler may also run the job at the start of a minute; stay clear of it.
async function awayFromTheMinute() {
  const second = new Date().getSeconds();
  if (second > 45 || second < 3) await new Promise((r) => setTimeout(r, ((63 - second) % 60) * 1000));
}

beforeAll(async () => {
  saved = storedAddress() ?? null;
  server = createServer((req, res) => {
    seen.push({ method: req.method, url: req.url, headers: req.headers });
    res.end("ok");
  });
  await new Promise<void>((ready) => server.listen(0, "0.0.0.0", ready));
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  storeAddress(saved);
  server.close();
});

beforeEach(() => {
  seen = [];
});

describe("keep-awake job", () => {
  it("is scheduled every 4 minutes", () => {
    expect(sqlRows("select schedule, active from cron.job where jobname = 'hq-keep-awake'")).toEqual([{ schedule: "*/4 * * * *", active: true }]);
  });

  it("does nothing while no address is stored", async () => {
    await awayFromTheMinute();
    storeAddress(null);
    expect(runJob()).toBeNull();
    await new Promise((r) => setTimeout(r, 1500));
    expect(seen).toEqual([]);
  }, 40_000);

  it("asks once for the public sign-in page of the stored address, and sends no secret", async () => {
    await awayFromTheMinute();
    storeAddress(`http://host.docker.internal:${port}/api/notify`);
    expect(runJob()).not.toBeNull();
    await expect.poll(() => seen.length, { timeout: 8000 }).toBe(1);
    await new Promise((r) => setTimeout(r, 1500));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: "GET", url: "/sign-in" });
    expect(seen[0].headers.authorization).toBeUndefined();
    expect(seen[0].headers.cookie).toBeUndefined();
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
