import { beforeAll, describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount, type TestAccount } from "../support/accounts";

// Scratch pad (plan slice 47, spec P74): each account's notes are private to that account,
// enforced by the database itself. Local Supabase.
let a: TestAccount;
let b: TestAccount;
let note: string;
let aItem: string;
let bItem: string;

beforeAll(async () => {
  a = await newSignedInAccount("notes-a");
  b = await newSignedInAccount("notes-b");
  const n = await a.db.from("notes").insert({ body: "A's private note" }).select("id").single();
  if (n.error) throw new Error(`A could not add a note: ${n.error.message}`);
  note = n.data.id;
  const ai = await a.db.from("items").insert({ title: "A's item" }).select("id").single();
  if (ai.error) throw new Error(ai.error.message);
  aItem = ai.data.id;
  const bi = await b.db.from("items").insert({ title: "B's item" }).select("id").single();
  if (bi.error) throw new Error(bi.error.message);
  bItem = bi.data.id;
});

describe("A can use its own notes", () => {
  it("reads, marks with its own item, and the mark clears when the item is deleted", async () => {
    expect((await a.db.from("notes").select("body")).data).toEqual([{ body: "A's private note" }]);
    const marked = await a.db.from("notes").update({ item_id: aItem }).eq("id", note).select("item_id");
    expect(marked.data).toEqual([{ item_id: aItem }]);
    const gone = await a.db.from("items").delete().eq("id", aItem);
    expect(gone.error).toBeNull();
    expect((await a.db.from("notes").select("body, item_id").eq("id", note)).data).toEqual([{ body: "A's private note", item_id: null }]);
  });
  it("cannot mark a note with another account's item", async () => {
    const { error } = await a.db.from("notes").update({ item_id: bItem }).eq("id", note);
    expect(error).not.toBeNull();
    expect((await a.db.from("notes").select("item_id").eq("id", note)).data).toEqual([{ item_id: null }]);
  });
  it("cannot save an empty note or one over 2,000 characters", async () => {
    expect((await a.db.from("notes").insert({ body: "   " })).error).not.toBeNull();
    expect((await a.db.from("notes").insert({ body: "x".repeat(2001) })).error).not.toBeNull();
    expect((await a.db.from("notes").select("id")).data).toHaveLength(1);
  });
});

describe("B cannot reach A's notes", () => {
  it("sees none, in a list or by id", async () => {
    const all = await b.db.from("notes").select("*");
    expect(all.error).toBeNull();
    expect(all.data).toEqual([]);
    expect((await b.db.from("notes").select("id").eq("id", note)).data).toEqual([]);
  });
  it("changes and deletes nothing", async () => {
    expect((await b.db.from("notes").update({ body: "changed by B" }).eq("id", note).select("id")).data).toEqual([]);
    expect((await b.db.from("notes").delete().eq("id", note).select("id")).data).toEqual([]);
    expect((await a.db.from("notes").select("body").eq("id", note)).data).toEqual([{ body: "A's private note" }]);
  });
  it("cannot plant a note in A's account, or move its own there", async () => {
    expect((await b.db.from("notes").insert({ body: "planted by B", account_id: a.id })).error).not.toBeNull();
    const mine = await b.db.from("notes").insert({ body: "B's own note" }).select("id").single();
    expect(mine.error).toBeNull();
    const moved = await b.db.from("notes").update({ account_id: a.id }).eq("id", mine.data!.id);
    expect(moved.error).not.toBeNull();
    expect((await a.db.from("notes").select("body")).data).toEqual([{ body: "A's private note" }]);
  });
});

describe("a visitor who is not signed in", () => {
  it("reads nothing and adds nothing", async () => {
    const anon = anonymousClient();
    const read = await anon.from("notes").select("id");
    expect(read.data ?? []).toEqual([]);
    expect((await anon.from("notes").insert({ body: "anon plant", account_id: a.id })).error).not.toBeNull();
  });
});
