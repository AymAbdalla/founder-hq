import { beforeAll, describe, expect, it } from "vitest";
import { newSignedInAccount, type TestAccount } from "../support/accounts";

// Plan slice 26: an item's state (To do, Doing, Done) stays in step with its done time, each
// account numbers its own items, and an import key can be used once per account. Local Supabase.
let a: TestAccount;
let b: TestAccount;

beforeAll(async () => {
  a = await newSignedInAccount("state-a");
  b = await newSignedInAccount("state-b");
});

const add = (who: TestAccount, row: Record<string, unknown>) => who.db.from("items").insert(row).select("*").single();
const change = (who: TestAccount, id: string, row: Record<string, unknown>) => who.db.from("items").update(row).eq("id", id).select("*").single();

describe("item state", () => {
  it("starts as To do, and refuses a state it doesn't know", async () => {
    const { data } = await add(a, { title: "New" });
    expect(data).toMatchObject({ state: "todo", done_at: null });
    expect((await add(a, { title: "Odd", state: "blocked" })).error).not.toBeNull();
  });

  it("ticking done sets the state to Done, and reopening sets it back to To do", async () => {
    const { data: item } = await add(a, { title: "Tick me", state: "doing" });
    const ticked = await change(a, item!.id, { done_at: new Date().toISOString() });
    expect(ticked.data).toMatchObject({ state: "done" });
    const reopened = await change(a, item!.id, { done_at: null });
    expect(reopened.data).toMatchObject({ state: "todo", done_at: null });
  });

  it("moving to Done sets the done time, and moving out clears it", async () => {
    const { data: item } = await add(a, { title: "Move me" });
    const doing = await change(a, item!.id, { state: "doing" });
    expect(doing.data).toMatchObject({ state: "doing", done_at: null });
    const done = await change(a, item!.id, { state: "done" });
    expect(done.data!.done_at).not.toBeNull();
    const back = await change(a, item!.id, { state: "doing" });
    expect(back.data).toMatchObject({ state: "doing", done_at: null });
  });

  it("an item added as done gets both, whichever one was given", async () => {
    const byState = await add(a, { title: "Born done", state: "done" });
    expect(byState.data!.done_at).not.toBeNull();
    const when = "2026-11-05T10:00:00+00:00";
    const byTime = await add(a, { title: "Born ticked", done_at: when });
    expect(byTime.data!.state).toBe("done");
    expect(new Date(byTime.data!.done_at).toISOString()).toBe(new Date(when).toISOString());
  });

  it("an edit that touches neither leaves both alone", async () => {
    const { data: item } = await add(a, { title: "Rename me", state: "doing" });
    const renamed = await change(a, item!.id, { title: "Renamed" });
    expect(renamed.data).toMatchObject({ state: "doing", done_at: null, title: "Renamed" });
  });
});

describe("item reference numbers", () => {
  it("numbers each account's items on their own, counting up", async () => {
    const first = await add(b, { title: "B one" });
    const second = await add(b, { title: "B two" });
    expect(second.data!.ref_number).toBe(first.data!.ref_number + 1);
    const other = await add(a, { title: "A next" });
    const { count } = await a.db.from("items").select("id", { count: "exact", head: true });
    expect(other.data!.ref_number).toBe(count);
  });

  it("ignores a number sent by the browser, on add and on edit", async () => {
    const added = await add(b, { title: "Sneaky", ref_number: 9999 });
    expect(added.data!.ref_number).not.toBe(9999);
    const edited = await change(b, added.data!.id, { ref_number: 1 });
    expect(edited.data!.ref_number).toBe(added.data!.ref_number);
  });

  it("does not reuse a number after its item is deleted", async () => {
    const gone = await add(b, { title: "Soon gone" });
    await b.db.from("items").delete().eq("id", gone.data!.id);
    const next = await add(b, { title: "After" });
    expect(next.data!.ref_number).toBe(gone.data!.ref_number + 1);
  });
});

describe("import keys", () => {
  const key = "a".repeat(64);
  it("accepts a key once per account, and lets another account use the same one", async () => {
    expect((await add(a, { title: "Imported", import_key: key })).error).toBeNull();
    expect((await add(a, { title: "Imported again", import_key: key })).error).not.toBeNull();
    expect((await add(b, { title: "Imported elsewhere", import_key: key })).error).toBeNull();
  });

  it("refuses a key that is not a 64-character hash", async () => {
    expect((await add(a, { title: "Bad key", import_key: "plan-line-1" })).error).not.toBeNull();
  });
});
