import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The webhook route with the database stubbed out: the order of the checks, what each refusal
// does or does not touch, and what reaches the server log (never titles, names or secrets).
const admin = vi.hoisted(() => ({
  githubHookForDelivery: vi.fn(),
  githubMatchCandidates: vi.fn(),
  recordGithubDelivery: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => admin);

import { POST } from "@/app/api/github/webhook/[hookId]/route";

const HOOK = randomUUID();
const ACCOUNT = randomUUID();
const secret = randomBytes(32).toString("hex");
const TITLE = `Secret-plan-${randomBytes(4).toString("hex")}`;
const REPO = `org-${randomBytes(4).toString("hex")}/repo`;

const sign = (body: string | Buffer, key = secret) => "sha256=" + createHmac("sha256", key).update(body).digest("hex");
const merged = (title = TITLE, body = "") =>
  JSON.stringify({ action: "closed", repository: { full_name: REPO }, pull_request: { number: 5, title, body, merged: true } });

function call(body: string | Buffer, headers: Record<string, string> = {}, hookId: string = HOOK) {
  const request = new NextRequest(`http://localhost/api/github/webhook/${hookId}`, {
    method: "POST",
    body: new Uint8Array(Buffer.from(body)),
    headers: { "content-type": "application/json", "x-github-event": "pull_request", "x-github-delivery": randomUUID(), "x-hub-signature-256": sign(body), ...headers },
  });
  return POST(request, { params: Promise.resolve({ hookId }) });
}

let logs: string[];
beforeEach(() => {
  logs = [];
  vi.spyOn(console, "log").mockImplementation((line: string) => void logs.push(String(line)));
  admin.githubHookForDelivery.mockResolvedValue({ hook: { accountId: ACCOUNT, secret }, failed: false });
  admin.githubMatchCandidates.mockResolvedValue([{ id: "i1", refNumber: 1, title: TITLE, done: false, archived: false }]);
  admin.recordGithubDelivery.mockResolvedValue("ticked");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const untouched = () => {
  expect(admin.githubMatchCandidates).not.toHaveBeenCalled();
  expect(admin.recordGithubDelivery).not.toHaveBeenCalled();
};

describe("webhook route", () => {
  it("ticks on a signed merged pull request, naming the account in every database call", async () => {
    const res = await call(merged());
    expect(res.status).toBe(200);
    expect(admin.githubMatchCandidates).toHaveBeenCalledWith(ACCOUNT, [], TITLE.toLowerCase());
    expect(admin.recordGithubDelivery).toHaveBeenCalledWith(ACCOUNT, HOOK, expect.objectContaining({ outcome: "ticked", itemIds: ["i1"], number: 5 }));
  });

  it("answers 404 to a bad id without asking the database", async () => {
    const res = await call(merged(), {}, "not-a-uuid");
    expect(res.status).toBe(404);
    expect(admin.githubHookForDelivery).not.toHaveBeenCalled();
  });

  it("answers an unknown hook exactly like a bad id", async () => {
    admin.githubHookForDelivery.mockResolvedValue({ hook: null, failed: false });
    const unknown = await call(merged());
    const bad = await call(merged(), {}, "zzz");
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual(await bad.json());
    untouched();
  });

  it("fails closed when the database can't be asked", async () => {
    admin.githubHookForDelivery.mockResolvedValue({ hook: null, failed: true });
    expect((await call(merged())).status).toBe(500);
    untouched();
  });

  it.each([
    ["missing signature", { "x-hub-signature-256": "" }],
    ["wrong secret", { "x-hub-signature-256": "sha256=" + createHmac("sha256", "other").update("x").digest("hex") }],
    ["wrong prefix", { "x-hub-signature-256": sign(merged()).slice(7) }],
  ])("refuses %s with 401 and does nothing", async (_n, headers) => {
    const res = await call(merged(), headers);
    expect(res.status).toBe(401);
    untouched();
  });

  it("refuses an altered body that still carries the old signature", async () => {
    const original = merged();
    const res = await call(merged(TITLE + "!"), { "x-hub-signature-256": sign(original) });
    expect(res.status).toBe(401);
    untouched();
  });

  it("refuses a body over 1 MB, declared or not, with 413, before checking the signature", async () => {
    const big = Buffer.alloc(1_000_001, 97);
    const res = await call(big, { "x-hub-signature-256": "sha256=" + "0".repeat(64) });
    expect(res.status).toBe(413);
    untouched();
  });

  it("needs a delivery id", async () => {
    expect((await call(merged(), { "x-github-delivery": "" })).status).toBe(400);
    expect((await call(merged(), { "x-github-delivery": "x".repeat(101) })).status).toBe(400);
    untouched();
  });

  it("answers 400 to a signed body that isn't JSON, and ticks nothing", async () => {
    expect((await call("not json")).status).toBe(400);
    untouched();
  });

  it("reports a repeated delivery as a duplicate", async () => {
    admin.recordGithubDelivery.mockResolvedValue("duplicate");
    const res = await call(merged());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, note: "duplicate" });
  });

  it("logs a ping and other events as ignored, and never looks for items", async () => {
    admin.recordGithubDelivery.mockResolvedValue("ignored");
    expect((await call(JSON.stringify({ zen: "hi" }), { "x-github-event": "ping" })).status).toBe(200);
    expect((await call(JSON.stringify({ action: "opened", pull_request: { merged: false, title: "x" } }))).status).toBe(200);
    expect(admin.githubMatchCandidates).not.toHaveBeenCalled();
    expect(admin.recordGithubDelivery).toHaveBeenCalledTimes(2);
    for (const [, , d] of admin.recordGithubDelivery.mock.calls) expect(d).toMatchObject({ outcome: "ignored", itemIds: [] });
  });

  it("asks for title matches only when no reference is present", async () => {
    await call(merged("Plain title", "closes HQ-3"));
    expect(admin.githubMatchCandidates).toHaveBeenCalledWith(ACCOUNT, [3], "");
  });

  it("answers a failure inside with 500 and no detail", async () => {
    admin.recordGithubDelivery.mockRejectedValue(new Error(`boom ${TITLE}`));
    const res = await call(merged());
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain(TITLE);
  });

  it("logs only the event, path without the hook id, status and outcome", async () => {
    await call(merged());
    await call(merged(), { "x-hub-signature-256": "sha256=" + "0".repeat(64) });
    await call(merged(), {}, "bad");
    admin.recordGithubDelivery.mockRejectedValue(new Error(`boom ${TITLE} ${secret}`));
    await call(merged());
    expect(logs.length).toBeGreaterThanOrEqual(4);
    const all = logs.join("\n");
    for (const forbidden of [TITLE, REPO, secret, HOOK, ACCOUNT, "sha256="]) expect(all).not.toContain(forbidden);
    for (const line of logs) {
      expect(JSON.parse(line)).toMatchObject({ event: "github_webhook", method: "POST", path: "/api/github/webhook/[hookId]" });
    }
  });
});
