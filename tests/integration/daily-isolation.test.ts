import { beforeAll, describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount, type TestAccount } from "../support/accounts";

// Daily (plan slice 35): each account's challenges, must-dos, ticks, pauses and rules are
// private to that account, enforced by the database itself. Local Supabase, all five tables.
let a: TestAccount;
let b: TestAccount;
let challenge: string;
let mustDo: string;
let rule: string;
let pause: string;

beforeAll(async () => {
  a = await newSignedInAccount("daily-a");
  b = await newSignedInAccount("daily-b");
  const c = await a.db.from("daily_challenges").insert({ name: "A's private challenge", length_days: 30, start_date: "2026-12-01", tracked_from: "2026-12-01", time_zone: "America/New_York" }).select("id").single();
  if (c.error) throw new Error(`A could not add a challenge: ${c.error.message}`);
  challenge = c.data.id;
  const m = await a.db.from("daily_must_dos").insert({ challenge_id: challenge, title: "A's must-do", position: 0, added_on: "2026-12-01" }).select("id").single();
  if (m.error) throw new Error(m.error.message);
  mustDo = m.data.id;
  const t = await a.db.from("daily_ticks").insert({ must_do_id: mustDo, day: "2026-12-02" });
  if (t.error) throw new Error(t.error.message);
  const p = await a.db.from("daily_pauses").insert({ challenge_id: challenge, start_day: "2026-12-03", reason: "illness" }).select("id").single();
  if (p.error) throw new Error(p.error.message);
  pause = p.data.id;
  const r = await a.db.from("daily_rules").insert({ area: "work", body: "A's private rule", position: 0 }).select("id").single();
  if (r.error) throw new Error(r.error.message);
  rule = r.data.id;
});

const TABLES = ["daily_challenges", "daily_must_dos", "daily_ticks", "daily_pauses", "daily_rules"] as const;

describe("A can use its own rows", () => {
  it("reads all five tables", async () => {
    for (const table of TABLES) expect((await a.db.from(table).select("*")).data, table).toHaveLength(1);
  });
});

describe("B cannot read A's rows", () => {
  it("sees nothing in any of the five tables", async () => {
    for (const table of TABLES) {
      const { data, error } = await b.db.from(table).select("*");
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }
  });
  it("sees nothing when asking for A's rows by id", async () => {
    expect((await b.db.from("daily_challenges").select("id").eq("id", challenge)).data).toEqual([]);
    expect((await b.db.from("daily_must_dos").select("id").eq("id", mustDo)).data).toEqual([]);
    expect((await b.db.from("daily_pauses").select("id").eq("id", pause)).data).toEqual([]);
    expect((await b.db.from("daily_rules").select("id").eq("id", rule)).data).toEqual([]);
  });
});

describe("B cannot change A's rows", () => {
  it("updates nothing", async () => {
    const c = await b.db.from("daily_challenges").update({ name: "changed by B" }).eq("id", challenge).select("id");
    const m = await b.db.from("daily_must_dos").update({ title: "changed by B" }).eq("id", mustDo).select("id");
    const p = await b.db.from("daily_pauses").update({ end_day: "2026-12-04" }).eq("id", pause).select("id");
    const r = await b.db.from("daily_rules").update({ body: "changed by B" }).eq("id", rule).select("id");
    for (const result of [c, m, p, r]) expect(result.data ?? []).toEqual([]);
    expect((await a.db.from("daily_challenges").select("name").eq("id", challenge).single()).data).toEqual({ name: "A's private challenge" });
    expect((await a.db.from("daily_must_dos").select("title").eq("id", mustDo).single()).data).toEqual({ title: "A's must-do" });
    expect((await a.db.from("daily_pauses").select("end_day").eq("id", pause).single()).data).toEqual({ end_day: null });
    expect((await a.db.from("daily_rules").select("body").eq("id", rule).single()).data).toEqual({ body: "A's private rule" });
  });

  it("cannot move its own rows into A's account", async () => {
    const mine = await b.db.from("daily_rules").insert({ area: "work", body: "B's own rule", position: 0 }).select("id").single();
    expect(mine.error).toBeNull();
    const moved = await b.db.from("daily_rules").update({ account_id: a.id }).eq("id", mine.data!.id);
    expect(moved.error).not.toBeNull();
    expect((await a.db.from("daily_rules").select("body")).data?.map((r) => r.body)).not.toContain("B's own rule");
  });
});

describe("B cannot delete A's rows", () => {
  it("deletes nothing, and a tick cannot be removed either", async () => {
    for (const [table, key, value] of [
      ["daily_ticks", "must_do_id", mustDo],
      ["daily_pauses", "id", pause],
      ["daily_rules", "id", rule],
      ["daily_must_dos", "id", mustDo],
      ["daily_challenges", "id", challenge],
    ] as const) {
      const { data } = await b.db.from(table).delete().eq(key, value).select();
      expect(data ?? [], table).toEqual([]);
    }
    for (const table of TABLES) expect((await a.db.from(table).select("*")).data, table).toHaveLength(1);
  });
});

describe("B cannot add a row in A's name", () => {
  it("is refused on every table", async () => {
    const asA = { account_id: a.id };
    const results = await Promise.all([
      b.db.from("daily_challenges").insert({ ...asA, name: "planted", length_days: 5, start_date: "2026-12-01", tracked_from: "2026-12-01", time_zone: "UTC" }),
      b.db.from("daily_rules").insert({ ...asA, area: "work", body: "planted", position: 0 }),
    ]);
    for (const r of results) expect(r.error).not.toBeNull();
    expect((await a.db.from("daily_challenges").select("name")).data?.map((r) => r.name)).toEqual(["A's private challenge"]);
    expect((await a.db.from("daily_rules").select("body")).data?.map((r) => r.body)).toEqual(["A's private rule"]);
  });
});

describe("B cannot attach rows to A's challenge or must-do", () => {
  it("cannot add a must-do to A's challenge, in its own name or A's", async () => {
    const own = await b.db.from("daily_must_dos").insert({ challenge_id: challenge, title: "planted", position: 1, added_on: "2026-12-01" });
    expect(own.error).not.toBeNull();
    const asA = await b.db.from("daily_must_dos").insert({ account_id: a.id, challenge_id: challenge, title: "planted", position: 1, added_on: "2026-12-01" });
    expect(asA.error).not.toBeNull();
  });
  it("cannot add a tick to A's must-do", async () => {
    expect((await b.db.from("daily_ticks").insert({ must_do_id: mustDo, day: "2026-12-04" })).error).not.toBeNull();
    expect((await b.db.from("daily_ticks").insert({ account_id: a.id, must_do_id: mustDo, day: "2026-12-04" })).error).not.toBeNull();
  });
  it("cannot add a pause to A's challenge", async () => {
    expect((await b.db.from("daily_pauses").insert({ challenge_id: challenge, start_day: "2026-12-05", reason: "other" })).error).not.toBeNull();
    expect((await b.db.from("daily_pauses").insert({ account_id: a.id, challenge_id: challenge, start_day: "2026-12-05", reason: "other" })).error).not.toBeNull();
  });
  it("cannot point its own must-do at A's challenge by updating it", async () => {
    const own = await b.db.from("daily_challenges").insert({ name: "B's", length_days: 5, start_date: "2026-12-01", tracked_from: "2026-12-01", time_zone: "UTC" }).select("id").single();
    const mine = await b.db.from("daily_must_dos").insert({ challenge_id: own.data!.id, title: "B's must-do", position: 0, added_on: "2026-12-01" }).select("id").single();
    expect(mine.error).toBeNull();
    const moved = await b.db.from("daily_must_dos").update({ challenge_id: challenge }).eq("id", mine.data!.id);
    expect(moved.error).not.toBeNull();
    const pausedAway = await b.db.from("daily_pauses").insert({ challenge_id: own.data!.id, start_day: "2026-12-05", reason: "other" }).select("id").single();
    expect(pausedAway.error).toBeNull();
    const movedPause = await b.db.from("daily_pauses").update({ challenge_id: challenge }).eq("id", pausedAway.data!.id);
    expect(movedPause.error).not.toBeNull();
  });
  it("leaves A's data as it was", async () => {
    expect((await a.db.from("daily_must_dos").select("title")).data).toEqual([{ title: "A's must-do" }]);
    expect((await a.db.from("daily_ticks").select("day")).data).toEqual([{ day: "2026-12-02" }]);
    expect((await a.db.from("daily_pauses").select("id")).data).toHaveLength(1);
  });
});

describe("someone who is not signed in", () => {
  it("sees nothing", async () => {
    for (const table of TABLES) expect((await anonymousClient().from(table).select("*")).data ?? [], table).toEqual([]);
  });
  it("can add nothing", async () => {
    const anon = anonymousClient();
    const results = await Promise.all([
      anon.from("daily_challenges").insert({ account_id: a.id, name: "anon", length_days: 5, start_date: "2026-12-01", tracked_from: "2026-12-01", time_zone: "UTC" }),
      anon.from("daily_must_dos").insert({ account_id: a.id, challenge_id: challenge, title: "anon", position: 0, added_on: "2026-12-01" }),
      anon.from("daily_ticks").insert({ account_id: a.id, must_do_id: mustDo, day: "2026-12-09" }),
      anon.from("daily_pauses").insert({ account_id: a.id, challenge_id: challenge, start_day: "2026-12-09", reason: "other" }),
      anon.from("daily_rules").insert({ account_id: a.id, area: "work", body: "anon", position: 0 }),
    ]);
    for (const r of results) expect(r.error).not.toBeNull();
  });
});
