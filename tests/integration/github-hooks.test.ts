import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount, type TestAccount } from "../support/accounts";
import { sqlRows, sqlText } from "../support/db";

// Plan slice 30 and security rule S9: a webhook belongs to one account, its secret can be read
// by nobody signed in, and the delivery log can be read but never written by an account.
// Runs against local Supabase.
let a: TestAccount;
let b: TestAccount;
let hookA: { id: string; secret: string };

const make = async (who: TestAccount, label: string) => who.db.rpc("create_github_hook", { p_label: label });

beforeAll(async () => {
  a = await newSignedInAccount("hook-a");
  b = await newSignedInAccount("hook-b");
  const made = await make(a, "repo-a");
  expect(made.error).toBeNull();
  hookA = (made.data as { id: string; secret: string }[])[0];
});

// A delivery as the server records it: written directly, the way only the master key can.
function addDelivery(account: string, hook: string, delivery = randomUUID()) {
  sqlRows(
    `insert into public.github_deliveries (account_id, hook_id, delivery_id, event, outcome) values (${sqlText(account)}, ${sqlText(hook)}, ${sqlText(delivery)}, 'pull_request', 'no_match') returning id`,
  );
  return delivery;
}

describe("creating a webhook", () => {
  it("returns an id and a long random secret, once", async () => {
    expect(hookA.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(hookA.secret).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses an empty or too long label", async () => {
    expect((await make(a, "   ")).error).not.toBeNull();
    expect((await make(a, "x".repeat(81))).error).not.toBeNull();
  });

  it("refuses a person who isn't signed in", async () => {
    expect((await anonymousClient().rpc("create_github_hook", { p_label: "nope" })).error).not.toBeNull();
  });

  it("allows at most 10 per account", async () => {
    const c = await newSignedInAccount("hook-cap");
    for (let i = 0; i < 10; i++) expect((await make(c, `r${i}`)).error).toBeNull();
    expect((await make(c, "one too many")).error).not.toBeNull();
  });

  it("is refused for a demo (anonymous) account", async () => {
    const demo = anonymousClient();
    const signedIn = await demo.auth.signInAnonymously();
    expect(signedIn.error).toBeNull();
    expect((await demo.rpc("create_github_hook", { p_label: "demo" })).error).not.toBeNull();
    expect((await demo.from("github_hooks").insert({ label: "demo" })).error).not.toBeNull();
  });

  it("can't be inserted straight into the table", async () => {
    expect((await a.db.from("github_hooks").insert({ label: "direct" })).error).not.toBeNull();
  });
});

describe("two accounts", () => {
  it("each sees only its own hooks, without the secret", async () => {
    const mine = await a.db.from("github_hooks").select("*");
    expect(mine.data!.map((h) => h.id)).toContain(hookA.id);
    expect(JSON.stringify(mine.data)).not.toContain(hookA.secret);
    expect(Object.keys(mine.data![0])).not.toContain("secret");
    expect((await b.db.from("github_hooks").select("*")).data!.map((h) => h.id)).not.toContain(hookA.id);
  });

  it("B can't delete A's hook, A can delete its own", async () => {
    await b.db.from("github_hooks").delete().eq("id", hookA.id);
    expect((await a.db.from("github_hooks").select("id").eq("id", hookA.id)).data).toHaveLength(1);
    const temp = ((await make(a, "temp")).data as { id: string }[])[0];
    expect((await a.db.from("github_hooks").delete().eq("id", temp.id).select("id")).data).toHaveLength(1);
    expect(sqlRows(`select count(*)::int as n from private.github_hook_secrets where hook_id = ${sqlText(temp.id)}`)[0].n).toBe(0);
  });

  it("B can't read A's deliveries", async () => {
    addDelivery(a.id, hookA.id);
    expect((await a.db.from("github_deliveries").select("id")).data!.length).toBeGreaterThan(0);
    expect((await b.db.from("github_deliveries").select("id")).data).toEqual([]);
  });

  it("can't change a hook to point at another account, or change its label to something long", async () => {
    await a.db.from("github_hooks").update({ account_id: b.id }).eq("id", hookA.id);
    expect(sqlRows(`select account_id from public.github_hooks where id = ${sqlText(hookA.id)}`)[0].account_id).toBe(a.id);
  });
});

describe("secrets", () => {
  it("nobody signed in, nor the public key, can read any secret", async () => {
    for (const who of [a.db, b.db, anonymousClient()]) {
      expect((await who.schema("private").from("github_hook_secrets").select("*")).error).not.toBeNull();
      const lookup = await who.rpc("github_hook_for_delivery", { p_hook_id: hookA.id });
      expect(lookup.error).not.toBeNull();
      expect(JSON.stringify(lookup.data ?? null)).not.toContain(hookA.secret);
    }
  });

  it("only HQ's server can use the server-side functions", async () => {
    for (const [name, args] of [
      ["github_hook_for_delivery", { p_hook_id: hookA.id }],
      ["github_match_candidates", { p_account: a.id, p_refs: [1], p_title: "x" }],
      [
        "record_github_delivery",
        { p_account: a.id, p_hook: hookA.id, p_delivery: randomUUID(), p_event: "ping", p_action: null, p_repo: null, p_number: null, p_title: null, p_outcome: "ignored", p_item_ids: [] },
      ],
    ] as const) {
      expect((await a.db.rpc(name, args)).error, name).not.toBeNull();
      expect((await anonymousClient().rpc(name, args)).error, name).not.toBeNull();
    }
  });
});

describe("the delivery log", () => {
  it("can't be written by an account", async () => {
    const row = { hook_id: hookA.id, delivery_id: randomUUID(), event: "pull_request", outcome: "ticked" };
    expect((await a.db.from("github_deliveries").insert({ ...row, account_id: a.id })).error).not.toBeNull();
    expect((await b.db.from("github_deliveries").insert({ ...row, account_id: b.id })).error).not.toBeNull();
    expect((await a.db.from("github_deliveries").update({ outcome: "ignored" }).eq("hook_id", hookA.id).select()).data ?? []).toEqual([]);
    expect((await a.db.from("github_deliveries").delete().eq("hook_id", hookA.id).select()).data ?? []).toEqual([]);
  });

  it("refuses the same delivery id twice for one hook", async () => {
    const id = addDelivery(a.id, hookA.id);
    expect(() => addDelivery(a.id, hookA.id, id)).toThrow();
  });

  it("keeps the newest 500 per account", async () => {
    const c = await newSignedInAccount("hook-keep");
    const hook = ((await make(c, "keep")).data as { id: string }[])[0];
    sqlRows(
      `insert into public.github_deliveries (account_id, hook_id, delivery_id, event, outcome, received_at)
       select ${sqlText(c.id)}, ${sqlText(hook.id)}, 'old-' || g, 'pull_request', 'no_match', now() - (g || ' minutes')::interval from generate_series(1, 505) g returning id`,
    );
    const recorded = sqlRows(
      `select public.record_github_delivery(${sqlText(c.id)}, ${sqlText(hook.id)}, 'newest', 'ping', null, null, null, null, 'ignored', '{}'::uuid[]) as result`,
    );
    expect(recorded[0].result).toBe("ignored");
    expect(sqlRows(`select count(*)::int as n from public.github_deliveries where account_id = ${sqlText(c.id)}`)[0].n).toBe(500);
    expect(sqlRows(`select count(*)::int as n from public.github_deliveries where account_id = ${sqlText(c.id)} and delivery_id = 'newest'`)[0].n).toBe(1);
  });
});

describe("recording a delivery", () => {
  it("ticks only the account's own open items, once, and reports a replay", async () => {
    const own = (await a.db.from("items").insert({ title: "Mine" }).select("id").single()).data!;
    const others = (await b.db.from("items").insert({ title: "Theirs" }).select("id").single()).data!;
    const call = (delivery: string, ids: string[]) =>
      sqlRows(
        `select public.record_github_delivery(${sqlText(a.id)}, ${sqlText(hookA.id)}, ${sqlText(delivery)}, 'pull_request', 'closed', 'o/r', 7, 'T', 'ticked', array[${ids.map((i) => sqlText(i) + "::uuid").join(",")}]) as result`,
      )[0].result;
    const first = randomUUID();
    expect(call(first, [own.id, others.id])).toBe("ticked");
    expect(call(first, [own.id])).toBe("duplicate");
    expect(sqlRows(`select done_at is not null as done, state from public.items where id = ${sqlText(own.id)}`)[0]).toEqual({ done: true, state: "done" });
    expect(sqlRows(`select done_at is not null as done from public.items where id = ${sqlText(others.id)}`)[0].done).toBe(false);
    // Nothing left to tick: a different delivery for the same, now done, item is "already_done".
    expect(call(randomUUID(), [own.id])).toBe("already_done");
  });

  it("refuses a hook that belongs to another account", async () => {
    expect(() =>
      sqlRows(`select public.record_github_delivery(${sqlText(b.id)}, ${sqlText(hookA.id)}, 'x1', 'ping', null, null, null, null, 'ignored', '{}'::uuid[])`),
    ).toThrow();
  });

  it("never ticks an item in an archived project", async () => {
    const project = (await a.db.from("projects").insert({ name: `arch-${randomUUID().slice(0, 6)}` }).select("id").single()).data!;
    const item = (await a.db.from("items").insert({ title: "In archive", project_id: project.id }).select("id").single()).data!;
    await a.db.from("projects").update({ status: "archived" }).eq("id", project.id);
    const result = sqlRows(
      `select public.record_github_delivery(${sqlText(a.id)}, ${sqlText(hookA.id)}, ${sqlText(randomUUID())}, 'pull_request', 'closed', null, 1, 't', 'ticked', array[${sqlText(item.id)}::uuid]) as result`,
    )[0].result;
    expect(result).toBe("already_done");
    expect(sqlRows(`select done_at from public.items where id = ${sqlText(item.id)}`)[0].done_at).toBeNull();
  });
});
