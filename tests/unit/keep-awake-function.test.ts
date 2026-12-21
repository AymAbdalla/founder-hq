import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { keepAwake } from "../../supabase/functions/keep-awake/handler";

// Plan slice 24: the small Supabase function that requests HQ's sign-in page from Virginia.
// Runs the real handler against a small web server that stands in for the site.
type Seen = { method?: string; url?: string; headers: IncomingMessage["headers"] };
const secret = randomBytes(32).toString("hex");
let server: Server;
let site: string;
let seen: Seen[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    seen.push({ method: req.method, url: req.url, headers: req.headers });
    res.setHeader("x-vercel-id", "iad1::pdx1::test");
    res.end("private page text");
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(() => {
  seen = [];
});

const call = (init: RequestInit = {}, url = "https://functions.example.test/keep-awake") =>
  new Request(url, { method: "POST", headers: { authorization: `Bearer ${secret}` }, ...init });

describe("keep-awake function", () => {
  it("requests the sign-in page once and reports the status and route, not the page", async () => {
    const answer = await keepAwake(call(), { secret, site });
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ status: 200, route: "iad1::pdx1::test" });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: "GET", url: "/sign-in" });
  });

  it("sends the site no secret and no cookie", async () => {
    await keepAwake(call({ headers: { authorization: `Bearer ${secret}`, cookie: "a=b" } }), { secret, site });
    expect(seen[0].headers.authorization).toBeUndefined();
    expect(seen[0].headers.cookie).toBeUndefined();
    expect(JSON.stringify(seen[0].headers)).not.toContain(secret);
  });

  it("refuses a missing or wrong secret and requests nothing", async () => {
    for (const headers of [{}, { authorization: "Bearer wrong" }, { authorization: secret }, { authorization: `Bearer ${secret}x` }] as Record<string, string>[]) {
      expect((await keepAwake(call({ headers }), { secret, site })).status).toBe(401);
    }
    expect(seen).toEqual([]);
  });

  it("refuses everyone while its own secret is not set or too short", async () => {
    for (const own of [undefined, "", "short"]) {
      const answer = await keepAwake(call({ headers: { authorization: `Bearer ${own ?? ""}` } }), { secret: own, site });
      expect(answer.status).toBe(401);
    }
    expect(seen).toEqual([]);
  });

  it("answers only to POST", async () => {
    expect((await keepAwake(call({ method: "GET" }), { secret, site })).status).toBe(405);
    expect(seen).toEqual([]);
  });

  it("can't be pointed at another address by the request", async () => {
    const other = "https://functions.example.test/keep-awake?site=http://169.254.169.254/&url=http://evil.example";
    const answer = await keepAwake(call({ body: JSON.stringify({ site: "http://evil.example" }) }, other), { secret, site });
    expect(answer.status).toBe(200);
    expect(seen.map((s) => s.url)).toEqual(["/sign-in"]);
  });

  it("says so in plain fields when the site can't be reached or isn't set", async () => {
    for (const bad of ["http://127.0.0.1:1", undefined, "not an address"]) {
      const answer = await keepAwake(call(), { secret, site: bad });
      expect(answer.status).toBe(502);
      expect(await answer.json()).toEqual({ error: "The site could not be reached." });
    }
  });
});
