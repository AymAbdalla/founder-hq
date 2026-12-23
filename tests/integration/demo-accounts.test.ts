import { beforeAll, describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount, type TestAccount } from "../support/accounts";
import { localSql, sqlRows } from "../support/db";

// Plan slice 31: a demo visitor gets a throwaway (anonymous) account. It must be held apart
// from real accounts by the same row-level security, must not be able to sign a device up for
// notifications, is deleted after 24 hours without ever touching a real account, and the number
// of new demo accounts per hour is capped. Local Supabase.
async function newDemoAccount(): Promise<TestAccount> {
  const db = anonymousClient();
  const { data, error } = await db.auth.signInAnonymously();
  if (error || !data.user) throw new Error(`Could not start a demo account: ${error?.message}`);
  return { email: "", id: data.user.id, db };
}

let demo: TestAccount;
let real: TestAccount;

beforeAll(async () => {
  demo = await newDemoAccount();
  real = await newSignedInAccount("demo-real");
});

describe("a demo account is a separate account", () => {
  it("carries is_anonymous in its verified claims, and a real account does not", async () => {
    expect((await demo.db.auth.getClaims()).data?.claims.is_anonymous).toBe(true);
    expect((await real.db.auth.getClaims()).data?.claims.is_anonymous).not.toBe(true);
  });

  it("sees none of a real account's rows, and the real account sees none of its rows", async () => {
    const mine = await demo.db.from("projects").insert({ name: "Demo-only project" }).select("id").single();
    const theirs = await real.db.from("projects").insert({ name: "Real-only project" }).select("id").single();
    expect(mine.error).toBeNull();
    expect(theirs.error).toBeNull();
    const demoItem = await demo.db.from("items").insert({ title: "Demo-only item", project_id: mine.data!.id }).select("id").single();
    const realItem = await real.db.from("items").insert({ title: "Real-only item", project_id: theirs.data!.id }).select("id").single();

    expect((await demo.db.from("projects").select("id")).data).toEqual([{ id: mine.data!.id }]);
    expect((await real.db.from("projects").select("id")).data).toEqual([{ id: theirs.data!.id }]);
    expect((await demo.db.from("items").select("id").eq("id", realItem.data!.id)).data).toEqual([]);
    expect((await real.db.from("items").select("id").eq("id", demoItem.data!.id)).data).toEqual([]);
  });

  it("cannot write into, change or delete the other account's rows", async () => {
    const realItem = await real.db.from("items").insert({ title: "Stay as you are" }).select("id").single();
    const intoReal = await demo.db.from("items").insert({ title: "Planted", account_id: real.id });
    expect(intoReal.error).not.toBeNull();
    const changed = await demo.db.from("items").update({ title: "Changed" }).eq("id", realItem.data!.id).select("id");
    expect(changed.data).toEqual([]);
    const removed = await demo.db.from("items").delete().eq("id", realItem.data!.id).select("id");
    expect(removed.data).toEqual([]);
    expect((await real.db.from("items").select("title").eq("id", realItem.data!.id).single()).data).toEqual({ title: "Stay as you are" });
    const planted = await real.db.from("items").select("id").eq("title", "Planted");
    expect(planted.data).toEqual([]);
  });
});

describe("Daily rows of a demo account and a real account", () => {
  const challenge = { name: "30-day reset", length_days: 30, start_date: "2026-12-01", tracked_from: "2026-12-01", time_zone: "America/New_York" };

  it("stay apart, in both directions, and cannot be written into the other account", async () => {
    const mine = await demo.db.from("daily_challenges").insert(challenge).select("id").single();
    const theirs = await real.db.from("daily_challenges").insert({ ...challenge, name: "Real-only challenge" }).select("id").single();
    expect(mine.error).toBeNull();
    expect(theirs.error).toBeNull();
    expect((await demo.db.from("daily_challenges").select("id").eq("id", theirs.data!.id)).data).toEqual([]);
    expect((await real.db.from("daily_challenges").select("id").eq("id", mine.data!.id)).data).toEqual([]);
    expect((await demo.db.from("daily_must_dos").insert({ challenge_id: theirs.data!.id, title: "Planted", position: 0, added_on: "2026-12-01" })).error).not.toBeNull();
    expect((await demo.db.from("daily_rules").insert({ account_id: real.id, area: "work", body: "Planted", position: 0 })).error).not.toBeNull();
  });
});

describe("notification sign-ups", () => {
  const sign = (n: string) => ({ p_endpoint: `https://push.example.test/${n}-${Date.now()}`, p_p256dh: "p256dh-test", p_auth: "auth-test" });

  it("are refused for a demo account", async () => {
    const { error } = await demo.db.rpc("register_push_subscription", sign("demo"));
    expect(error).not.toBeNull();
    expect((await demo.db.from("push_subscriptions").select("id")).data).toEqual([]);
  });

  it("are still allowed for a real account", async () => {
    const { error } = await real.db.rpc("register_push_subscription", sign("real"));
    expect(error).toBeNull();
    expect((await real.db.from("push_subscriptions").select("id")).data).toHaveLength(1);
  });

  it("are also blocked by a restrictive row-level-security rule on the table's inserts", () => {
    const rows = sqlRows(
      "select policyname, permissive, cmd, with_check from pg_policies where schemaname = 'public' and tablename = 'push_subscriptions' and cmd = 'INSERT'",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].permissive).toBe("RESTRICTIVE");
    expect(String(rows[0].with_check)).toContain("is_anonymous");
  });
});

describe("clean-up of old demo accounts", () => {
  it("deletes only anonymous accounts older than 24 hours, and their rows with them", async () => {
    const oldDemo = await newDemoAccount();
    const freshDemo = await newDemoAccount();
    const oldReal = await newSignedInAccount("demo-old-real");
    const project = await oldDemo.db.from("projects").insert({ name: "Old demo project" }).select("id").single();
    await oldDemo.db.from("items").insert({ title: "Old demo item", project_id: project.data!.id });
    await freshDemo.db.from("items").insert({ title: "Fresh demo item" });
    const oldChallenge = await oldDemo.db.from("daily_challenges").insert({ name: "Old demo challenge", length_days: 7, start_date: "2026-12-01", tracked_from: "2026-12-01", time_zone: "UTC" }).select("id").single();
    await oldDemo.db.from("daily_must_dos").insert({ challenge_id: oldChallenge.data!.id, title: "Old demo must-do", position: 0, added_on: "2026-12-01" });
    await oldDemo.db.from("daily_rules").insert({ area: "work", body: "Old demo rule", position: 0 });
    await oldReal.db.from("items").insert({ title: "Old real item" });

    localSql(`update auth.users set created_at = now() - interval '25 hours' where id in ('${oldDemo.id}', '${oldReal.id}')`);
    const deleted = sqlRows("select private.delete_old_demo_accounts() as n")[0].n as number;
    expect(deleted).toBeGreaterThanOrEqual(1);

    const left = sqlRows(`select id from auth.users where id in ('${oldDemo.id}', '${freshDemo.id}', '${oldReal.id}')`).map((r) => r.id);
    expect(left.sort()).toEqual([freshDemo.id, oldReal.id].sort());
    expect(sqlRows(`select id from public.items where account_id = '${oldDemo.id}'`)).toEqual([]);
    expect(sqlRows(`select id from public.projects where account_id = '${oldDemo.id}'`)).toEqual([]);
    for (const table of ["daily_challenges", "daily_must_dos", "daily_rules"]) {
      expect(sqlRows(`select 1 as n from public.${table} where account_id = '${oldDemo.id}'`), table).toEqual([]);
    }
    expect(sqlRows(`select id from public.items where account_id = '${oldReal.id}'`)).toHaveLength(1);
    expect(sqlRows(`select id from public.items where account_id = '${freshDemo.id}'`)).toHaveLength(1);
  });

  it("is not something the public or a signed-in account can call", async () => {
    // The private schema is closed to the API, so the function cannot even be reached.
    const viaApi = await real.db.rpc("delete_old_demo_accounts");
    expect(viaApi.error).not.toBeNull();
  });

  it("is scheduled every hour", () => {
    const jobs = sqlRows("select schedule, command from cron.job where jobname = 'hq-demo-cleanup'");
    expect(jobs).toHaveLength(1);
    expect(jobs[0].schedule).toMatch(/^\d+ \* \* \* \*$/);
    expect(String(jobs[0].command)).toContain("private.delete_old_demo_accounts");
  });
});

describe("the cap on new demo accounts", () => {
  it("allows up to the limit in an hour, then says busy", () => {
    const before = sqlRows("select count(*)::int as n from private.demo_starts where at > now() - interval '1 hour'")[0].n as number;
    const started = new Date().toISOString();
    try {
      const ask = () => sqlRows(`select public.allow_demo_start(${before + 2}) as answer`)[0].answer;
      expect([ask(), ask(), ask()]).toEqual(["ok", "ok", "busy"]);
      // A refused start is not recorded, so it never uses up the allowance.
      const after = sqlRows("select count(*)::int as n from private.demo_starts where at > now() - interval '1 hour'")[0].n as number;
      expect(after).toBe(before + 2);
    } finally {
      localSql(`delete from private.demo_starts where at >= '${started}'`);
    }
  });

  it("defaults to 60 an hour", () => {
    const text = String(sqlRows("select pg_get_functiondef('public.allow_demo_start'::regproc) as def")[0].def);
    expect(text).toMatch(/p_limit integer DEFAULT 60/i);
  });

  it("can be asked only by HQ's server", async () => {
    for (const who of [anonymousClient(), real.db, demo.db]) {
      const { data, error } = await who.rpc("allow_demo_start");
      expect(data).toBeNull();
      expect(error?.code).toBe("42501");
    }
  });
});

describe("how much a demo account can hold", () => {
  const rows = (n: number, name: string) => Array.from({ length: n }, (_, i) => ({ title: `${name} ${i}` }));

  it("stops at 300 items, even in one big add, and a real account is not limited", async () => {
    const fresh = await newDemoAccount();
    expect((await fresh.db.from("items").insert(rows(301, "too many"))).error).not.toBeNull();
    expect((await fresh.db.from("items").select("id")).data).toEqual([]);
    expect((await fresh.db.from("items").insert(rows(300, "fits"))).error).toBeNull();
    expect((await fresh.db.from("items").insert({ title: "one more" })).error).not.toBeNull();
    expect((await real.db.from("items").insert(rows(301, "real"))).error).toBeNull();
  });

  it("stops at 20 projects", async () => {
    const fresh = await newDemoAccount();
    const names = Array.from({ length: 20 }, (_, i) => ({ name: `Project ${i}` }));
    expect((await fresh.db.from("projects").insert(names)).error).toBeNull();
    expect((await fresh.db.from("projects").insert({ name: "One more" })).error).not.toBeNull();
  });
});

describe("adding an item for another account", () => {
  it("is refused the same way whether or not that account exists", async () => {
    const forReal = await demo.db.from("items").insert({ title: "Planted", account_id: real.id });
    const forNobody = await demo.db.from("items").insert({ title: "Planted", account_id: "00000000-0000-4000-8000-000000000001" });
    expect(forReal.error?.code).toBe("42501");
    expect(forNobody.error?.code).toBe("42501");
    expect(forNobody.error?.message).toBe(forReal.error?.message);
  });
});
