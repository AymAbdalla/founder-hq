import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount, type TestAccount } from "../support/accounts";
import { localSql, sqlRows, sqlText } from "../support/db";

// Plan slice 39a (docs/plans/agent-connection-and-assign.md): a connection belongs to one
// account, its key is stored only as a hash, the level is HQ's own record, and the functions a
// tool's request runs through can be reached by HQ's server alone. Runs against local Supabase.
let a: TestAccount;
let b: TestAccount;
let conn: { id: string; key: string };

type Made = { id: string; key: string };
const make = (who: TestAccount, label = "Claude on a laptop", level = "add", agent = "claude", tick = false) =>
  who.db.rpc("create_agent_connection", { p_label: label, p_agent: agent, p_level: level, p_can_tick: tick });
const sha = (key: string) => createHash("sha256").update(key).digest("hex");
// The server's lookup, run the way only the master key can.
const connect = (key: string, from = "test") =>
  sqlRows(`select * from public.agent_connect(${sqlText(sha(key))}, ${sqlText(from)})`)[0] as { outcome: string; connection_id: string | null; account_id: string | null; level: string | null };
const projects = (connection: string) => sqlRows(`select name, open_tasks from public.agent_list_projects(${sqlText(connection)})`);
const refusal = (run: () => unknown): string => {
  try {
    run();
    return "allowed";
  } catch (error) {
    const e = error as { stderr?: Buffer; stdout?: Buffer };
    return `${e.stdout ?? ""}${e.stderr ?? ""}` || String(error);
  }
};
const makeStale = (who: TestAccount) => localSql(`update auth.sessions set created_at = now() - interval '20 minutes' where user_id = ${sqlText(who.id)}`);

beforeAll(async () => {
  a = await newSignedInAccount("agent-a");
  b = await newSignedInAccount("agent-b");
  const made = await make(a);
  expect(made.error).toBeNull();
  conn = (made.data as Made[])[0];
  const p = await a.db.from("projects").insert({ name: "Garden shed" }).select("id").single();
  expect(p.error).toBeNull();
  expect((await a.db.from("items").insert({ title: "Buy timber", project_id: p.data!.id })).error).toBeNull();
  expect((await b.db.from("projects").insert({ name: "B's secret project" })).error).toBeNull();
});

describe("making a connection", () => {
  it("returns a key that starts with hq_ and is long and random", () => {
    expect(conn.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(conn.key).toMatch(/^hq_[0-9a-f]{64}$/);
  });

  it("stores only the hash: the key is in no table", () => {
    const stored = sqlRows(`select key_hash from private.agent_connection_keys where connection_id = ${sqlText(conn.id)}`);
    expect(stored).toEqual([{ key_hash: sha(conn.key) }]);
    const row = sqlRows(`select to_jsonb(c)::text as t from public.agent_connections c where id = ${sqlText(conn.id)}`)[0].t as string;
    expect(row).not.toContain(conn.key);
    expect(row).not.toContain(sha(conn.key));
  });

  it("starts at the level asked for, tick switch off, ending in 90 days", async () => {
    const { data } = await a.db.from("agent_connections").select("label, agent, level, can_tick, expires_at, revoked_at").eq("id", conn.id).single();
    expect(data).toMatchObject({ label: "Claude on a laptop", agent: "claude", level: "add", can_tick: false, revoked_at: null });
    const days = (new Date(data!.expires_at).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(89.9);
    expect(days).toBeLessThan(90.1);
  });

  it("refuses a bad label, agent or level, a visitor, and a demo account", async () => {
    expect((await make(a, "   ")).error).not.toBeNull();
    expect((await make(a, "x".repeat(81))).error).not.toBeNull();
    expect((await make(a, "ok", "admin")).error).not.toBeNull();
    expect((await make(a, "ok", "add", "skynet")).error).not.toBeNull();
    expect((await anonymousClient().rpc("create_agent_connection", { p_label: "x", p_agent: "claude", p_level: "add", p_can_tick: false })).error).not.toBeNull();
    const demo = anonymousClient();
    expect((await demo.auth.signInAnonymously()).error).toBeNull();
    expect((await demo.rpc("create_agent_connection", { p_label: "x", p_agent: "claude", p_level: "add", p_can_tick: false })).error).not.toBeNull();
  });

  it("allows 5 live connections and refuses a 6th", async () => {
    const c = await newSignedInAccount("agent-limit");
    for (let i = 0; i < 5; i++) expect((await make(c, `tool ${i}`)).error).toBeNull();
    const sixth = await make(c, "one too many");
    expect(sixth.error?.message).toContain("too_many");
    const first = (await c.db.from("agent_connections").select("id").order("created_at").limit(1)).data![0].id;
    expect((await c.db.rpc("disconnect_agent", { p_id: first })).data).toBe(true);
    expect((await make(c, "room again")).error).toBeNull();
  });
});

describe("the server's lookup", () => {
  it("finds the connection and its account from the key", () => {
    expect(connect(conn.key)).toMatchObject({ outcome: "ok", connection_id: conn.id, account_id: a.id, level: "add" });
  });

  it("says no to a wrong key and to a key with one character changed", () => {
    expect(connect("hq_" + "0".repeat(64)).outcome).toBe("no");
    const last = conn.key.at(-1) === "a" ? "b" : "a";
    expect(connect(conn.key.slice(0, -1) + last).outcome).toBe("no");
  });

  it("makes one place's wrong keys wait after 20 in a minute, while a right key from that place still works", () => {
    // A new name each run: wrong keys from an earlier run would still count for a minute.
    const guesser = `guesser-${Date.now()}`;
    for (let i = 0; i < 20; i++) expect(connect(`hq_${String(i).padStart(64, "0")}`, guesser).outcome).toBe("no");
    expect(connect("hq_" + "f".repeat(64), guesser).outcome).toBe("wait");
    // A dead key hammering from a shared address must not lock out the working keys beside it.
    expect(connect(conn.key, guesser)).toMatchObject({ outcome: "ok", connection_id: conn.id });
    expect(connect("hq_" + "e".repeat(64), "someone-else").outcome).toBe("no");
    // While waiting, more wrong keys are not written down, so the list cannot be grown without end.
    const before = sqlRows(`select count(*)::int as n from private.agent_misses where subject = ${sqlText(guesser)}`)[0].n;
    for (let i = 0; i < 5; i++) connect(`hq_${String(i).padStart(64, "9")}`, guesser);
    expect(sqlRows(`select count(*)::int as n from private.agent_misses where subject = ${sqlText(guesser)}`)[0].n).toBe(before);
  });

  it("lists that account's projects and never another's", () => {
    expect(projects(conn.id)).toEqual([{ name: "Garden shed", open_tasks: 1 }]);
  });
});

describe("nobody signed in can use the server's side", () => {
  it("an account cannot run the lookup or a tool, even with its own connection", async () => {
    expect((await a.db.rpc("agent_connect", { p_key_hash: sha(conn.key), p_from: "x" })).error).not.toBeNull();
    expect((await a.db.rpc("agent_list_projects", { p_connection: conn.id })).error).not.toBeNull();
    expect((await anonymousClient().rpc("agent_list_projects", { p_connection: conn.id })).error).not.toBeNull();
  });

  it("an account cannot add, change or delete a connection row directly", async () => {
    expect((await a.db.from("agent_connections").insert({ account_id: a.id, label: "x", agent: "claude", expires_at: new Date().toISOString() })).error).not.toBeNull();
    await a.db.from("agent_connections").update({ level: "work" }).eq("id", conn.id);
    await a.db.from("agent_connections").delete().eq("id", conn.id);
    expect((await a.db.from("agent_connections").select("level").eq("id", conn.id)).data).toEqual([{ level: "add" }]);
  });
});

describe("another account", () => {
  it("sees none of A's connections and can change none of them", async () => {
    expect((await b.db.from("agent_connections").select("id")).data).toEqual([]);
    expect((await b.db.rpc("disconnect_agent", { p_id: conn.id })).data).toBe(false);
    expect((await b.db.rpc("set_agent_level", { p_id: conn.id, p_level: "read", p_can_tick: false })).data).toBe(false);
    expect((await b.db.rpc("replace_agent_key", { p_id: conn.id })).error).not.toBeNull();
    expect(connect(conn.key).outcome).toBe("ok");
  });
});

describe("levels, proof and cancelling", () => {
  it("lowers a level at once; the tool then lacks what it lost", async () => {
    const c = await newSignedInAccount("agent-level");
    const made = ((await make(c, "t", "add")).data as Made[])[0];
    expect((await c.db.rpc("set_agent_level", { p_id: made.id, p_level: "read", p_can_tick: false })).data).toBe(true);
    expect(connect(made.key).level).toBe("read");
  });

  it("needs a fresh sign-in to make a key, replace one, raise a level or switch ticking on", async () => {
    const c = await newSignedInAccount("agent-proof");
    const made = ((await make(c, "t", "read")).data as Made[])[0];
    makeStale(c);
    expect((await make(c, "second")).error?.message).toContain("needs_proof");
    expect((await c.db.rpc("replace_agent_key", { p_id: made.id })).error?.message).toContain("needs_proof");
    expect((await c.db.rpc("set_agent_level", { p_id: made.id, p_level: "work", p_can_tick: false })).error?.message).toContain("needs_proof");
    expect((await c.db.rpc("set_agent_level", { p_id: made.id, p_level: "read", p_can_tick: true })).error?.message).toContain("needs_proof");
    expect(connect(made.key).level).toBe("read");
    // Disconnecting takes access away, so it needs no proof.
    expect((await c.db.rpc("disconnect_agent", { p_id: made.id })).data).toBe(true);
  });

  it("a replaced key stops working and the new one works", async () => {
    const c = await newSignedInAccount("agent-replace");
    const made = ((await make(c)).data as Made[])[0];
    const fresh = (await c.db.rpc("replace_agent_key", { p_id: made.id })).data as string;
    expect(fresh).toMatch(/^hq_[0-9a-f]{64}$/);
    expect(fresh).not.toBe(made.key);
    expect(connect(made.key).outcome).toBe("no");
    expect(connect(fresh).outcome).toBe("ok");
  });

  it("a disconnected or expired connection is refused by the lookup and by the tool itself", async () => {
    const c = await newSignedInAccount("agent-off");
    const one = ((await make(c, "one")).data as Made[])[0];
    const two = ((await make(c, "two")).data as Made[])[0];
    expect((await c.db.rpc("disconnect_agent", { p_id: one.id })).data).toBe(true);
    expect(connect(one.key).outcome).toBe("no");
    expect(refusal(() => projects(one.id))).toContain("not_connected");
    localSql(`update public.agent_connections set expires_at = now() - interval '1 second' where id = ${sqlText(two.id)}`);
    expect(connect(two.key).outcome).toBe("no");
    expect(refusal(() => projects(two.id))).toContain("not_connected");
  });

  it("refuses the 121st read in a minute and notes each use", async () => {
    const c = await newSignedInAccount("agent-rate");
    const made = ((await make(c)).data as Made[])[0];
    localSql(`do $$ begin for i in 1..120 loop perform public.agent_list_projects(${sqlText(made.id)}); end loop; end $$`);
    expect(refusal(() => projects(made.id))).toContain("slow_down");
    const { data } = await c.db.from("agent_connections").select("calls_count, last_used_at").eq("id", made.id).single();
    expect(data!.calls_count).toBe(120);
    expect(data!.last_used_at).not.toBeNull();
  });
});

describe("every table people's data lives in stays closed", () => {
  it("has row-level security on, with no table forgotten", () => {
    const open = sqlRows("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity order by relname");
    expect(open).toEqual([]);
  });
});

// Fix after the independent check: a call HQ refuses still counts toward the minute's limit.
// The database undoes everything a refused call did, its own count included, so the server
// writes the count down in a step of its own.
describe("refused calls count toward the limit", () => {
  const count = (id: string, change: boolean) => localSql(`select public.agent_count_refusal(${sqlText(id)}, ${change})`);
  const calls = (id: string, change: boolean) =>
    sqlRows(`select count(*)::int as n from private.agent_calls where connection_id = ${sqlText(id)} and is_change = ${change} and at > now() - interval '1 minute'`)[0].n;

  it("a refused change inside the database leaves no count by itself, and the server's own step adds one", async () => {
    const c = await newSignedInAccount("agent-refused");
    const id = ((await make(c, "Refused a lot")).data as Made[])[0].id;
    expect(refusal(() => sqlRows(`select * from public.agent_add_note(${sqlText(id)}, 99999, 'hello')`))).toContain("not_found");
    expect(calls(id, true)).toBe(0);
    count(id, true);
    expect(calls(id, true)).toBe(1);
  });

  it("20 refused changes use up the minute: a good change is then told to slow down", async () => {
    const c = await newSignedInAccount("agent-refused-limit");
    const id = ((await make(c, "Refused to the limit")).data as Made[])[0].id;
    for (let i = 0; i < 20; i++) count(id, true);
    expect(refusal(() => sqlRows(`select * from public.agent_add_task(${sqlText(id)}, 'One more', null, null, 'todo', null, null)`))).toContain("slow_down");
    // Reads have their own, larger allowance and still work.
    expect(projects(id)).toEqual([]);
  });

  it("stops writing counts at the limit, and writes none for a connection that is not live", async () => {
    const c = await newSignedInAccount("agent-refused-cap");
    const id = ((await make(c, "Capped")).data as Made[])[0].id;
    for (let i = 0; i < 25; i++) count(id, true);
    expect(calls(id, true)).toBe(20);
    expect((await c.db.rpc("disconnect_agent", { p_id: id })).data).toBe(true);
    count(id, false);
    expect(calls(id, false)).toBe(0);
  });

  it("a signed-in account cannot run the counting step", async () => {
    expect((await a.db.rpc("agent_count_refusal", { p_connection: conn.id, p_is_change: true })).error).not.toBeNull();
  });
});
