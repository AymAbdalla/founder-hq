import { beforeAll, describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount, type TestAccount } from "../support/accounts";
import { sqlRows } from "../support/db";

// Daily (plan slice 35): what the database itself accepts and refuses for challenges,
// must-dos, ticks, pauses and rules. Local Supabase.
let a: TestAccount;
let challenge: string;
let mustDo: string;

beforeAll(async () => {
  a = await newSignedInAccount("daily-rules");
  challenge = await newChallenge();
  mustDo = (await addMustDo({ title: "Read 10 pages" })).data!.id;
});

const challengeRow = (over: Record<string, unknown> = {}) => ({ name: "30-day reset", length_days: 30, start_date: "2026-12-01", tracked_from: "2026-12-01", time_zone: "America/New_York", ...over });
const addChallenge = (over: Record<string, unknown> = {}, who: TestAccount = a) => who.db.from("daily_challenges").insert(challengeRow(over)).select("id").single();
async function newChallenge(who: TestAccount = a): Promise<string> {
  const r = await addChallenge({}, who);
  if (r.error) throw new Error(r.error.message);
  return r.data.id;
}
const addMustDo = (over: Record<string, unknown> = {}, on = challenge) =>
  a.db.from("daily_must_dos").insert({ challenge_id: on, title: "x", position: 0, added_on: "2026-12-01", ...over }).select("id").single();
const tickDay = (day: string, id = mustDo) => a.db.from("daily_ticks").insert({ must_do_id: id, day });
const addPause = (over: Record<string, unknown> = {}, on = challenge) => a.db.from("daily_pauses").insert({ challenge_id: on, start_day: "2026-12-03", reason: "illness", ...over }).select("id").single();
const addRule = (over: Record<string, unknown> = {}) => a.db.from("daily_rules").insert({ area: "work", body: "Ship something small every week", position: 0, ...over }).select("id").single();

describe("challenges", () => {
  it("owns the row by default, and keeps the zone", async () => {
    const { data } = await addChallenge();
    const row = await a.db.from("daily_challenges").select("account_id, time_zone, ended_on").eq("id", data!.id).single();
    expect(row.data).toEqual({ account_id: a.id, time_zone: "America/New_York", ended_on: null });
  });
  it("limits the name to 1 to 80 characters after trimming", async () => {
    expect((await addChallenge({ name: "   " })).error).not.toBeNull();
    expect((await addChallenge({ name: "n".repeat(80) })).error).toBeNull();
    expect((await addChallenge({ name: "n".repeat(81) })).error).not.toBeNull();
  });
  it("limits the length to 1 to 365 days", async () => {
    for (const length_days of [0, -1, 366]) expect((await addChallenge({ length_days })).error?.code, String(length_days)).toBe("23514");
    for (const length_days of [1, 365]) expect((await addChallenge({ length_days })).error, String(length_days)).toBeNull();
  });
  it("refuses tracking that starts before the start date", async () => {
    expect((await addChallenge({ start_date: "2026-12-05", tracked_from: "2026-12-04" })).error?.code).toBe("23514");
    expect((await addChallenge({ start_date: "2026-12-05", tracked_from: "2026-12-05" })).error).toBeNull();
  });
  it("needs a zone of 1 to 64 characters", async () => {
    expect((await addChallenge({ time_zone: "" })).error).not.toBeNull();
    expect((await addChallenge({ time_zone: "z".repeat(65) })).error).not.toBeNull();
  });
  it("updates updated_at on a change", async () => {
    const { data } = await addChallenge();
    const before = (await a.db.from("daily_challenges").select("updated_at").eq("id", data!.id).single()).data!.updated_at;
    await new Promise((r) => setTimeout(r, 20));
    await a.db.from("daily_challenges").update({ name: "renamed" }).eq("id", data!.id);
    const after = (await a.db.from("daily_challenges").select("updated_at").eq("id", data!.id).single()).data!.updated_at;
    expect(after > before).toBe(true);
  });
});

describe("must-dos", () => {
  it("limits the title to 1 to 120 characters", async () => {
    expect((await addMustDo({ title: " " })).error).not.toBeNull();
    expect((await addMustDo({ title: "t".repeat(120) })).error).toBeNull();
    expect((await addMustDo({ title: "t".repeat(121) })).error).not.toBeNull();
  });
  it("accepts the four areas, or none, and refuses another", async () => {
    for (const area of ["work", "fitness", "character", "lifestyle", null]) expect((await addMustDo({ area })).error, String(area)).toBeNull();
    expect((await addMustDo({ area: "money" })).error?.code).toBe("23514");
  });
  it("accepts only http and https links, up to 500 characters", async () => {
    for (const link of ["https://example.com/walk", "http://example.com"]) expect((await addMustDo({ link })).error, link).toBeNull();
    for (const link of ["javascript:alert(1)", "ftp://example.com", "example.com", "data:text/html,x"]) expect((await addMustDo({ link })).error?.code, link).toBe("23514");
    expect((await addMustDo({ link: `https://e.com/${"a".repeat(485)}` })).error).toBeNull();
    expect((await addMustDo({ link: `https://e.com/${"a".repeat(487)}` })).error).not.toBeNull();
  });
  it("refuses a removal date before the day it was added", async () => {
    expect((await addMustDo({ added_on: "2026-12-05", removed_on: "2026-12-04" })).error?.code).toBe("23514");
    expect((await addMustDo({ added_on: "2026-12-05", removed_on: "2026-12-05" })).error).toBeNull();
  });
});

describe("ticks", () => {
  it("has one tick per must-do and day", async () => {
    const m = (await addMustDo()).data!.id;
    expect((await tickDay("2026-12-02", m)).error).toBeNull();
    expect((await tickDay("2026-12-02", m)).error?.code).toBe("23505");
  });
  it("can be removed but not edited", async () => {
    const m = (await addMustDo()).data!.id;
    await tickDay("2026-12-02", m);
    const changed = await a.db.from("daily_ticks").update({ day: "2026-12-03" }).eq("must_do_id", m).select();
    expect(changed.data ?? []).toEqual([]);
    const removed = await a.db.from("daily_ticks").delete().eq("must_do_id", m).eq("day", "2026-12-02").select();
    expect(removed.data).toHaveLength(1);
  });
});

describe("pauses", () => {
  it("accepts illness, injury and other, and refuses a reason that is not one", async () => {
    for (const reason of ["illness", "injury", "other"]) expect((await addPause({ reason })).error, reason).toBeNull();
    expect((await addPause({ reason: "holiday" })).error?.code).toBe("23514");
  });
  it("refuses an end day before the start day", async () => {
    expect((await addPause({ start_day: "2026-12-05", end_day: "2026-12-04" })).error?.code).toBe("23514");
    expect((await addPause({ start_day: "2026-12-05", end_day: "2026-12-05" })).error).toBeNull();
  });
});

describe("rules", () => {
  it("limits the text to 1 to 200 characters and needs one of the four areas", async () => {
    expect((await addRule({ body: " " })).error).not.toBeNull();
    expect((await addRule({ body: "r".repeat(200) })).error).toBeNull();
    expect((await addRule({ body: "r".repeat(201) })).error).not.toBeNull();
    for (const area of ["work", "fitness", "character", "lifestyle"]) expect((await addRule({ area })).error, area).toBeNull();
    expect((await addRule({ area: "money" })).error?.code).toBe("23514");
    expect((await addRule({ area: null })).error).not.toBeNull();
  });
});

describe("deleting a challenge", () => {
  it("removes its must-dos, ticks and pauses with it", async () => {
    const id = await newChallenge();
    const m = (await addMustDo({}, id)).data!.id;
    await tickDay("2026-12-02", m);
    await addPause({}, id);
    expect((await a.db.from("daily_challenges").delete().eq("id", id).select()).data).toHaveLength(1);
    expect((await a.db.from("daily_must_dos").select("id").eq("challenge_id", id)).data).toEqual([]);
    expect((await a.db.from("daily_ticks").select("day").eq("must_do_id", m)).data).toEqual([]);
    expect((await a.db.from("daily_pauses").select("id").eq("challenge_id", id)).data).toEqual([]);
  });
  it("deleting a must-do removes its ticks", async () => {
    const m = (await addMustDo()).data!.id;
    await tickDay("2026-12-02", m);
    await a.db.from("daily_must_dos").delete().eq("id", m);
    expect((await a.db.from("daily_ticks").select("day").eq("must_do_id", m)).data).toEqual([]);
  });
});

describe("the structure of the tables", () => {
  const TABLES = ["daily_challenges", "daily_must_dos", "daily_ticks", "daily_pauses", "daily_rules"];
  it("turns on row-level security and closes the tables to the public and signed-out visitors", () => {
    const rls = sqlRows(`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname in (${TABLES.map((t) => `'${t}'`).join(",")})`);
    expect(rls).toHaveLength(5);
    for (const row of rls) expect(row.relrowsecurity, String(row.relname)).toBe(true);
    const anon = sqlRows(`select table_name from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'public') and table_name like 'daily\\_%'`);
    expect(anon).toEqual([]);
  });
  it("has an index on account_id and on each foreign key", () => {
    const names = sqlRows("select indexdef from pg_indexes where schemaname = 'public' and tablename like 'daily\\_%'").map((r) => String(r.indexdef));
    for (const t of TABLES) expect(names.some((d) => d.includes(`public.${t} `) && d.includes("(account_id")), `${t} account_id`).toBe(true);
    for (const col of ["challenge_id", "must_do_id"]) expect(names.some((d) => d.includes(`(${col}`) || d.includes(`, ${col}`)), col).toBe(true);
  });
});

describe("how much a demo account can hold", () => {
  async function demo(): Promise<TestAccount> {
    const db = anonymousClient();
    const { data, error } = await db.auth.signInAnonymously();
    if (error || !data.user) throw new Error(error?.message);
    return { email: "", id: data.user.id, db };
  }
  it("stops at 10 challenges, 100 must-dos and 100 rules, and a real account is not limited", async () => {
    const d = await demo();
    const rows = Array.from({ length: 11 }, (_, i) => challengeRow({ name: `c${i}` }));
    expect((await d.db.from("daily_challenges").insert(rows)).error).not.toBeNull();
    expect((await d.db.from("daily_challenges").insert(rows.slice(0, 10))).error).toBeNull();
    expect((await d.db.from("daily_challenges").insert(challengeRow())).error).not.toBeNull();
    const first = (await d.db.from("daily_challenges").select("id").limit(1).single()).data!.id;
    const must = (n: number) => Array.from({ length: n }, (_, i) => ({ challenge_id: first, title: `m${i}`, position: i, added_on: "2026-12-01" }));
    expect((await d.db.from("daily_must_dos").insert(must(101))).error).not.toBeNull();
    expect((await d.db.from("daily_must_dos").insert(must(100))).error).toBeNull();
    const rules = (n: number) => Array.from({ length: n }, (_, i) => ({ area: "work", body: `r${i}`, position: i }));
    expect((await d.db.from("daily_rules").insert(rules(101))).error).not.toBeNull();
    expect((await d.db.from("daily_rules").insert(rules(100))).error).toBeNull();
    expect((await a.db.from("daily_rules").insert(rules(101))).error).toBeNull();
  });
  it("stops at 100 pauses and 5000 ticks", async () => {
    const d = await demo();
    const c = (await d.db.from("daily_challenges").insert(challengeRow()).select("id").single()).data!.id;
    const pauses = (n: number) => Array.from({ length: n }, () => ({ challenge_id: c, start_day: "2026-12-03", reason: "other" }));
    expect((await d.db.from("daily_pauses").insert(pauses(101))).error).not.toBeNull();
    expect((await d.db.from("daily_pauses").insert(pauses(100))).error).toBeNull();
    const m = (await d.db.from("daily_must_dos").insert({ challenge_id: c, title: "m", position: 0, added_on: "2020-01-01" }).select("id").single()).data!.id;
    const day = (i: number) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
    const ticks = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ must_do_id: m, day: day(from + i) }));
    expect((await d.db.from("daily_ticks").insert(ticks(0, 5001))).error).not.toBeNull();
    expect((await d.db.from("daily_ticks").insert(ticks(0, 5000))).error).toBeNull();
    expect((await d.db.from("daily_ticks").insert(ticks(5000, 1))).error).not.toBeNull();
  });
});
