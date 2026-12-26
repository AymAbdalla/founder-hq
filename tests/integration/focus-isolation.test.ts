import { beforeAll, describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount, type TestAccount } from "../support/accounts";

// The focus log (plan docs/plans/focus-timer.md, slice 67): each account's logged rounds are
// private to that account, enforced by the database itself. Local Supabase.
let a: TestAccount;
let b: TestAccount;
let aItem: string;
let bItem: string;
let logged: string;

const row = (over: Record<string, unknown> = {}) => ({
  started_at: "2026-01-12T14:00:00Z",
  ended_at: "2026-01-12T14:25:00Z",
  planned_minutes: 25,
  focus_minutes: 25,
  ended: "break",
  ...over,
});

beforeAll(async () => {
  a = await newSignedInAccount("focus-a");
  b = await newSignedInAccount("focus-b");
  const ai = await a.db.from("items").insert({ title: "A's item" }).select("id").single();
  if (ai.error) throw new Error(ai.error.message);
  aItem = ai.data.id;
  const bi = await b.db.from("items").insert({ title: "B's item" }).select("id").single();
  if (bi.error) throw new Error(bi.error.message);
  bItem = bi.data.id;
  const added = await a.db.from("focus_sessions").insert(row({ item_id: aItem })).select("id").single();
  if (added.error) throw new Error(`A could not log a round: ${added.error.message}`);
  logged = added.data.id;
});

describe("A can use its own focus log", () => {
  it("reads its own rounds, with the task", async () => {
    expect((await a.db.from("focus_sessions").select("focus_minutes, item_id, ended")).data).toEqual([{ focus_minutes: 25, item_id: aItem, ended: "break" }]);
  });
  it("the same round sent twice is stored once", async () => {
    const again = await a.db.from("focus_sessions").insert(row({ id: logged, focus_minutes: 99 }));
    expect(again.error?.code).toBe("23505");
    expect((await a.db.from("focus_sessions").select("focus_minutes")).data).toEqual([{ focus_minutes: 25 }]);
  });
  it("cannot log a round against another account's task", async () => {
    expect((await a.db.from("focus_sessions").insert(row({ item_id: bItem }))).error).not.toBeNull();
    expect((await a.db.from("focus_sessions").select("id")).data).toHaveLength(1);
  });
  it("cannot log a round under another account", async () => {
    expect((await a.db.from("focus_sessions").insert(row({ account_id: b.id }))).error).not.toBeNull();
    expect((await b.db.from("focus_sessions").select("id")).data).toEqual([]);
  });
  it("cannot log minutes outside the limits, an end before the start, or an unknown ending", async () => {
    for (const bad of [{ focus_minutes: 0 }, { focus_minutes: 601 }, { planned_minutes: 4 }, { planned_minutes: 121 }, { ended_at: "2026-01-12T13:00:00Z" }, { ended: "bored" }]) {
      expect((await a.db.from("focus_sessions").insert(row(bad))).error).not.toBeNull();
    }
    expect((await a.db.from("focus_sessions").select("id")).data).toHaveLength(1);
  });
  it("a logged round is a record: it cannot be changed or deleted through the app's key", async () => {
    await a.db.from("focus_sessions").update({ focus_minutes: 500 }).eq("id", logged);
    await a.db.from("focus_sessions").delete().eq("id", logged);
    expect((await a.db.from("focus_sessions").select("focus_minutes")).data).toEqual([{ focus_minutes: 25 }]);
  });
  it("the round stays, without its task, when the task is deleted", async () => {
    expect((await a.db.from("items").delete().eq("id", aItem)).error).toBeNull();
    expect((await a.db.from("focus_sessions").select("focus_minutes, item_id")).data).toEqual([{ focus_minutes: 25, item_id: null }]);
  });
});

describe("B and signed-out visitors cannot reach A's focus log", () => {
  it("B reads none of A's rounds, by list or by id", async () => {
    expect((await b.db.from("focus_sessions").select("id")).data).toEqual([]);
    expect((await b.db.from("focus_sessions").select("id").eq("id", logged)).data).toEqual([]);
  });
  it("B cannot change or delete A's round", async () => {
    await b.db.from("focus_sessions").update({ focus_minutes: 1 }).eq("id", logged);
    await b.db.from("focus_sessions").delete().eq("id", logged);
    expect((await a.db.from("focus_sessions").select("focus_minutes")).data).toEqual([{ focus_minutes: 25 }]);
  });
  it("B sending A's round id again changes nothing and shows nothing", async () => {
    const sent = await b.db.from("focus_sessions").insert(row({ id: logged, focus_minutes: 7 }));
    expect(sent.error).not.toBeNull();
    expect((await b.db.from("focus_sessions").select("id")).data).toEqual([]);
    expect((await a.db.from("focus_sessions").select("focus_minutes")).data).toEqual([{ focus_minutes: 25 }]);
  });
  it("a signed-out visitor reads and writes nothing", async () => {
    const anon = anonymousClient();
    expect((await anon.from("focus_sessions").select("id")).data ?? []).toEqual([]);
    expect((await anon.from("focus_sessions").insert(row())).error).not.toBeNull();
  });
});
