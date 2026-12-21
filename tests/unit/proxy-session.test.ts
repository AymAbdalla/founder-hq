import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

// Plan slice 25: the proxy runs near the visitor, far from the sign-in service, so it may only
// go there when it must: to renew a sign-in that has run out. Runs the real proxy against a
// small server that stands in for the sign-in service.
let server: Server;
let asked: string[] = [];
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const now = () => Math.floor(Date.now() / 1000);

// Shaped like a real pass, but signed by nobody.
const pass = (expiresAt: number, id = "11111111-1111-4111-8111-111111111111") =>
  `${part({ alg: "ES256", kid: "test-key", typ: "JWT" })}.${part({ sub: id, exp: expiresAt, iat: expiresAt - 3600, role: "authenticated", aud: "authenticated" })}.${"A".repeat(86)}`;
const session = (expiresAt: number, renewal: string) => ({
  access_token: pass(expiresAt),
  refresh_token: renewal,
  token_type: "bearer",
  expires_in: 3600,
  expires_at: expiresAt,
  user: { id: "11111111-1111-4111-8111-111111111111", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-11-01T00:00:00Z" },
});

beforeAll(async () => {
  server = createServer((req, res) => {
    asked.push(`${req.method} ${req.url}`);
    res.setHeader("Content-Type", "application/json");
    if (req.url?.startsWith("/auth/v1/token")) res.end(JSON.stringify(session(now() + 3600, "renewed-key")));
    else res.end(JSON.stringify({ keys: [] }));
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-test-key");
});
afterAll(() => {
  vi.unstubAllEnvs();
  server.close();
});
beforeEach(() => {
  asked = [];
});

const COOKIE = "sb-127-auth-token";
const visit = (value?: object) =>
  new NextRequest("https://hq.example.test/inbox", {
    headers: value ? { cookie: `${COOKIE}=base64-${Buffer.from(JSON.stringify(value)).toString("base64url")}` } : {},
  });

describe("the proxy's trips to the sign-in service", () => {
  it("makes none for a visitor who is not signed in", async () => {
    await proxy(visit());
    expect(asked).toEqual([]);
  });

  it("makes none for a sign-in that is still current", async () => {
    const response = await proxy(visit(session(now() + 1800, "current-key")));
    expect(asked).toEqual([]);
    expect(response.cookies.getAll()).toEqual([]);
    expect(response.headers.get("content-security-policy")).toContain("nonce-");
  });

  it("makes exactly one, to renew, for a sign-in that has run out, and saves the new one", async () => {
    const response = await proxy(visit(session(now() - 60, "old-key")));
    expect(asked).toEqual(["POST /auth/v1/token?grant_type=refresh_token"]);
    const saved = response.cookies.getAll().find((c) => c.name.startsWith(COOKIE));
    expect(saved, "a new sign-in cookie").toBeDefined();
    const kept = JSON.parse(Buffer.from(saved!.value.replace(/^base64-/, ""), "base64url").toString());
    expect(kept.refresh_token).toBe("renewed-key");
  });
});
