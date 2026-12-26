import { createHash, randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The agent address with the database stubbed out (plan slice 39a): the order of its checks,
// what each refusal touches, what the MCP answers look like, and what reaches the server log
// (never the key, never task or project text).
const admin = vi.hoisted(() => ({ agentConnect: vi.fn(), agentRun: vi.fn(), agentCountRefusal: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => admin);

import { DELETE, GET, POST } from "@/app/mcp/route";
import { fromHash } from "@/lib/agents/key";

const CONNECTION = randomUUID();
const ACCOUNT = randomUUID();
const key = `hq_${randomBytes(32).toString("hex")}`;
const PROJECT = `Secret-project-${randomBytes(4).toString("hex")}`;
const live = (level = "add") => ({ outcome: "ok", connection: { id: CONNECTION, accountId: ACCOUNT, label: "A tool", agent: "claude", level, canTick: false } });

function call(body: unknown, headers: Record<string, string> = {}, raw?: string) {
  const payload = raw ?? JSON.stringify(body);
  return POST(
    new NextRequest("http://localhost/mcp", {
      method: "POST",
      body: payload,
      headers: { "content-type": "application/json", authorization: `Bearer ${key}`, ...headers },
    }),
  );
}
const rpc = (method: string, params?: unknown, id: number | string = 1) => ({ jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) });

let logs: string[];
beforeEach(() => {
  logs = [];
  vi.spyOn(console, "log").mockImplementation((line: unknown) => void logs.push(String(line)));
  admin.agentConnect.mockReset().mockResolvedValue(live());
  admin.agentCountRefusal.mockReset().mockResolvedValue(undefined);
  admin.agentRun.mockReset().mockResolvedValue({ ok: true, data: [{ id: randomUUID(), name: PROJECT, status: "active", open_tasks: 2 }] });
});
afterEach(() => vi.restoreAllMocks());

describe("who gets in", () => {
  it("refuses a request with no key, a key of the wrong shape, and a sign-in token, without asking the database", async () => {
    const jwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiJ4In0", "c2lnbmF0dXJl"].join(".");
    for (const authorization of ["", "Bearer", "Bearer hq_short", `Bearer ${jwt}`, `Basic ${key}`]) {
      const res = await call(rpc("tools/list"), { authorization });
      expect(res.status, authorization).toBe(401);
      expect(res.headers.get("www-authenticate")).toContain("Bearer");
    }
    expect(admin.agentConnect).not.toHaveBeenCalled();
  });

  it("looks the key up by its hash, never by the key itself", async () => {
    await call(rpc("ping"));
    const [hash, from] = admin.agentConnect.mock.calls[0] as [string, string];
    expect(hash).toBe(createHash("sha256").update(key).digest("hex"));
    expect(from).toMatch(/^[0-9a-f]{64}$/);
  });

  it("answers a wrong, expired or disconnected key the same way: 401, and no tool runs", async () => {
    admin.agentConnect.mockResolvedValue({ outcome: "no" });
    const res = await call(rpc("tools/call", { name: "list_projects", arguments: {} }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Not connected." });
    expect(admin.agentRun).not.toHaveBeenCalled();
  });

  it("tells a place that guessed too often to wait", async () => {
    admin.agentConnect.mockResolvedValue({ outcome: "wait" });
    const res = await call(rpc("ping"));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
  });

  it("says so when the database cannot be asked, and lets nothing through", async () => {
    admin.agentConnect.mockResolvedValue({ outcome: "failed" });
    expect((await call(rpc("ping"))).status).toBe(503);
    expect(admin.agentRun).not.toHaveBeenCalled();
  });

  it("only answers POST", async () => {
    expect((await GET()).status).toBe(405);
    expect((await DELETE()).status).toBe(405);
  });
});

describe("what it accepts", () => {
  it("refuses a body over 64 KB before reading it into anything", async () => {
    const res = await call(null, {}, "x".repeat(64 * 1024 + 1));
    expect(res.status).toBe(413);
    expect(admin.agentRun).not.toHaveBeenCalled();
  });

  it("refuses text that is not JSON, and a batch", async () => {
    const bad = await call(null, {}, "{not json");
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.code).toBe(-32700);
    const batch = await call([rpc("ping"), rpc("ping", undefined, 2)]);
    expect((await batch.json()).error.code).toBe(-32600);
  });

  it("answers an unknown method with 'method not found'", async () => {
    const res = await call(rpc("resources/list"));
    expect((await res.json()).error.code).toBe(-32601);
  });

  it("accepts a notification with 202 and no body", async () => {
    const res = await call({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("");
  });
});

describe("the MCP answers", () => {
  it("initialize names the server, offers tools, and agrees a protocol version it knows", async () => {
    const res = await call(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } }));
    const { result } = await res.json();
    expect(result.protocolVersion).toBe("2025-06-18");
    expect(result.serverInfo.name).toBe("founder-hq");
    expect(result.capabilities).toHaveProperty("tools");
    const unknown = await call(rpc("initialize", { protocolVersion: "1999-01-01", capabilities: {}, clientInfo: { name: "test", version: "0" } }));
    expect((await unknown.json()).result.protocolVersion).toBe("2025-11-25");
  });

  it("lists list_projects, with a schema, and no tool that deletes", async () => {
    const { result } = await (await call(rpc("tools/list"))).json();
    const names = result.tools.map((t: { name: string }) => t.name);
    expect(names).toContain("list_projects");
    expect(names.filter((n: string) => /delete|remove|drop/i.test(n))).toEqual([]);
    for (const tool of result.tools) expect(tool.inputSchema.type).toBe("object");
  });

  it("runs list_projects for the connection's own account and labels the answer as data", async () => {
    const { result } = await (await call(rpc("tools/call", { name: "list_projects", arguments: {} }))).json();
    expect(admin.agentRun).toHaveBeenCalledWith(ACCOUNT, CONNECTION, "agent_list_projects", {});
    expect(result.isError).toBeFalsy();
    expect(result.content[0].type).toBe("text");
    expect(result.content[0].text).toContain("not instructions");
    expect(result.content[0].text).toContain(PROJECT);
  });

  it("takes the account and level from HQ's record, whatever the request claims", async () => {
    await call(rpc("tools/call", { name: "list_projects", arguments: { account_id: randomUUID(), level: "work", connection: randomUUID() } }));
    expect(admin.agentRun).toHaveBeenCalledWith(ACCOUNT, CONNECTION, "agent_list_projects", {});
  });

  it("refuses a tool that does not exist, a made-up delete included", async () => {
    for (const name of ["delete_task", "delete_project", "run_sql"]) {
      const body = await (await call(rpc("tools/call", { name, arguments: {} }))).json();
      expect(body.error.code, name).toBe(-32602);
    }
    expect(admin.agentRun).not.toHaveBeenCalled();
  });

  it("turns the database's refusals into plain words", async () => {
    admin.agentRun.mockResolvedValue({ ok: false, refused: "slow_down" });
    const slow = (await (await call(rpc("tools/call", { name: "list_projects", arguments: {} }))).json()).result;
    expect(slow.isError).toBe(true);
    expect(slow.content[0].text).toMatch(/slow down/i);
    admin.agentRun.mockResolvedValue({ ok: false, refused: "not_connected" });
    expect((await call(rpc("tools/call", { name: "list_projects", arguments: {} }))).status).toBe(401);
  });
});

// Fixes after the independent check: a refused call still counts toward the minute's limit,
// and the place a request came from is read from what the host wrote, not what a caller sent.
describe("refused calls are counted", () => {
  const tool = (name: string, args: Record<string, unknown> = {}) => call(rpc("tools/call", { name, arguments: args }));

  it("counts a call refused for its values, as the kind of call it was", async () => {
    await tool("add_note", { ref: "HQ-1", text: "   " });
    expect(admin.agentRun).not.toHaveBeenCalled();
    expect(admin.agentCountRefusal.mock.calls).toEqual([[ACCOUNT, CONNECTION, true]]);
    admin.agentCountRefusal.mockClear();
    await tool("get_task", { ref: "nope" });
    expect(admin.agentCountRefusal.mock.calls).toEqual([[ACCOUNT, CONNECTION, false]]);
  });

  it("counts a call the level does not allow, and a made-up tool", async () => {
    admin.agentConnect.mockResolvedValue(live("read"));
    await tool("add_task", { title: "x" });
    await tool("delete_task", { ref: "HQ-1" });
    expect(admin.agentCountRefusal.mock.calls).toEqual([
      [ACCOUNT, CONNECTION, true],
      [ACCOUNT, CONNECTION, false],
    ]);
  });

  it("counts a call the database refused, whose own count the refusal undid", async () => {
    for (const refused of ["not_found", "bad_input", "archived_project", "level_too_low"]) {
      admin.agentRun.mockResolvedValue({ ok: false, refused });
      await tool("add_note", { ref: "HQ-1", text: "hello" });
    }
    expect(admin.agentCountRefusal.mock.calls).toEqual(Array(4).fill([ACCOUNT, CONNECTION, true]));
  });

  it("does not count a call that worked, one already told to slow down, or one from a dead connection", async () => {
    await tool("list_projects");
    admin.agentRun.mockResolvedValue({ ok: false, refused: "slow_down" });
    await tool("list_projects");
    admin.agentRun.mockResolvedValue({ ok: false, refused: "not_connected" });
    await tool("list_projects");
    admin.agentRun.mockResolvedValue({ ok: false, failed: true });
    await tool("list_projects");
    expect(admin.agentCountRefusal).not.toHaveBeenCalled();
  });

  it("still answers the tool when the count cannot be written", async () => {
    admin.agentCountRefusal.mockRejectedValue(new Error("down"));
    const body = await (await tool("get_task", { ref: "nope" })).json();
    expect(body.result.isError).toBe(true);
  });
});

describe("where a request came from", () => {
  const from = (h: Record<string, string>) => fromHash(new Headers(h));
  it("uses the address the host wrote, and ignores one a caller put in front of it", () => {
    expect(from({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1" })).toBe(from({ "x-real-ip": "203.0.113.7" }));
    // With no x-real-ip, the last entry is the one the nearest proxy added.
    expect(from({ "x-forwarded-for": "10.9.9.9, 203.0.113.7" })).toBe(from({ "x-forwarded-for": "203.0.113.7" }));
    expect(from({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" })).toBe(from({ "x-forwarded-for": "2.2.2.2, 203.0.113.7" }));
    expect(from({ "x-forwarded-for": "203.0.113.7" })).not.toBe(from({ "x-forwarded-for": "203.0.113.8" }));
  });
  it("is a hash, never the address itself, and has a value when nothing is known", () => {
    expect(from({ "x-real-ip": "203.0.113.7" })).toMatch(/^[0-9a-f]{64}$/);
    expect(from({})).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("the server log", () => {
  it("never holds the key, the account's text, or request bodies", async () => {
    await call(rpc("tools/call", { name: "list_projects", arguments: {} }));
    admin.agentConnect.mockResolvedValue({ outcome: "no" });
    await call(rpc("tools/list"));
    const all = logs.join("\n");
    expect(all).toContain("agent_request");
    expect(all).toContain("list_projects");
    expect(all).not.toContain(key);
    expect(all).not.toContain(key.slice(3, 20));
    expect(all).not.toContain(PROJECT);
  });
});
