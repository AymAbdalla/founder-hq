import { beforeAll, describe, expect, it } from "vitest";
import { newSignedInAccount, type TestAccount } from "../support/accounts";

// Plan slice 48: `doing_since` is set by the database when an item enters Doing, cleared when
// it leaves, and cannot be written by a signed-in request. Local Supabase.
let a: TestAccount;
let b: TestAccount;
const since = async (id: string) => (await a.db.from("items").select("state, doing_since").eq("id", id).single()).data!;
const recent = (iso: string) => Math.abs(Date.now() - Date.parse(iso)) < 60_000;

beforeAll(async () => {
  a = await newSignedInAccount("doing-a");
  b = await newSignedInAccount("doing-b");
});

describe("doing_since", () => {
  it("is empty for a new To do item, set on entering Doing, kept while there, cleared on leaving", async () => {
    const made = await a.db.from("items").insert({ title: "Paint the sign" }).select("id").single();
    const id = made.data!.id;
    expect(await since(id)).toEqual({ state: "todo", doing_since: null });

    await a.db.from("items").update({ state: "doing" }).eq("id", id);
    const entered = await since(id);
    expect(entered.state).toBe("doing");
    expect(recent(entered.doing_since)).toBe(true);

    // Another change while in Doing keeps the time it entered.
    await a.db.from("items").update({ title: "Paint the shop sign" }).eq("id", id);
    expect((await since(id)).doing_since).toBe(entered.doing_since);

    await a.db.from("items").update({ state: "done" }).eq("id", id);
    expect(await since(id)).toEqual({ state: "done", doing_since: null });
    await a.db.from("items").update({ state: "todo" }).eq("id", id);
    expect(await since(id)).toEqual({ state: "todo", doing_since: null });
  });

  it("is set when an item is added straight into Doing", async () => {
    const made = await a.db.from("items").insert({ title: "Already started", state: "doing" }).select("id").single();
    expect(recent((await since(made.data!.id)).doing_since)).toBe(true);
  });

  it("cannot be written by a signed-in request", async () => {
    const made = await a.db.from("items").insert({ title: "Backdated", state: "doing", doing_since: "2020-01-01T00:00:00Z" }).select("id").single();
    const id = made.data!.id;
    expect(recent((await since(id)).doing_since)).toBe(true);
    const before = (await since(id)).doing_since;
    await a.db.from("items").update({ doing_since: "2020-01-01T00:00:00Z" }).eq("id", id);
    expect((await since(id)).doing_since).toBe(before);
    const todo = await a.db.from("items").insert({ title: "Never started", doing_since: "2020-01-01T00:00:00Z" }).select("id").single();
    expect(await since(todo.data!.id)).toEqual({ state: "todo", doing_since: null });
  });

  it("stays private: another account cannot read it", async () => {
    expect((await b.db.from("items").select("doing_since")).data).toEqual([]);
  });
});
