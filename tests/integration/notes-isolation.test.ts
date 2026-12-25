import { beforeAll, describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount, type TestAccount } from "../support/accounts";

// Scratch pad (plan slice 47, spec P74): each account's notes are private to that account,
// enforced by the database itself. Local Supabase.
let a: TestAccount;
let b: TestAccount;
let note: string;
let aItem: string;
let bItem: string;
let aProject: string;
let bProject: string;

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
  const ap = await a.db.from("projects").insert({ name: "A's project" }).select("id").single();
  if (ap.error) throw new Error(ap.error.message);
  aProject = ap.data.id;
  const bp = await b.db.from("projects").insert({ name: "B's project" }).select("id").single();
  if (bp.error) throw new Error(bp.error.message);
  bProject = bp.data.id;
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
  it("cannot save an empty note or one over 10,000 characters; 10,000 fits", async () => {
    expect((await a.db.from("notes").insert({ body: "   " })).error).not.toBeNull();
    expect((await a.db.from("notes").insert({ body: "x".repeat(10001) })).error).not.toBeNull();
    const fits = await a.db.from("notes").insert({ body: "x".repeat(10000) }).select("id").single();
    expect(fits.error).toBeNull();
    await a.db.from("notes").delete().eq("id", fits.data!.id);
    expect((await a.db.from("notes").select("id")).data).toHaveLength(1);
  });
});

// The always-there pad (plan slice 60): a note has an optional title, project and type, can be
// pinned, and remembers when its words were last edited.
describe("A can tag, title and pin its own notes", () => {
  it("a new note starts untitled, untagged and unpinned, edited when it was made", async () => {
    const row = await a.db.from("notes").select("title, project_id, kind, pinned, created_at, updated_at").eq("id", note).single();
    expect(row.error).toBeNull();
    expect(row.data).toMatchObject({ title: null, project_id: null, kind: null, pinned: false });
    expect(row.data!.updated_at).toBe(row.data!.created_at);
  });
  it("a title alone is a note; a title over 120 characters or a blank one is refused", async () => {
    const titled = await a.db.from("notes").insert({ title: "Only a title", body: "" }).select("id").single();
    expect(titled.error).toBeNull();
    expect((await a.db.from("notes").insert({ title: "t".repeat(121), body: "x" })).error).not.toBeNull();
    expect((await a.db.from("notes").insert({ title: "  ", body: "x" })).error).not.toBeNull();
    expect((await a.db.from("notes").insert({ title: null, body: "" })).error).not.toBeNull();
    await a.db.from("notes").delete().eq("id", titled.data!.id);
  });
  it("takes its own project and one of the three types, and refuses any other type", async () => {
    const tagged = await a.db.from("notes").update({ project_id: aProject, kind: "idea" }).eq("id", note).select("project_id, kind");
    expect(tagged.data).toEqual([{ project_id: aProject, kind: "idea" }]);
    for (const kind of ["note", "later"]) expect((await a.db.from("notes").update({ kind }).eq("id", note)).error).toBeNull();
    expect((await a.db.from("notes").update({ kind: "urgent" }).eq("id", note)).error).not.toBeNull();
  });
  it("cannot tag a note with another account's project, when changing it or when adding it", async () => {
    expect((await a.db.from("notes").update({ project_id: bProject }).eq("id", note)).error).not.toBeNull();
    expect((await a.db.from("notes").insert({ body: "tagged at birth", project_id: bProject })).error).not.toBeNull();
    expect((await a.db.from("notes").select("project_id").eq("id", note)).data).toEqual([{ project_id: aProject }]);
  });
  it("editing the words moves the edited time; pinning and marking with an item do not", async () => {
    const before = (await a.db.from("notes").select("updated_at").eq("id", note).single()).data!.updated_at;
    const item = await a.db.from("items").insert({ title: "A's second item" }).select("id").single();
    await a.db.from("notes").update({ pinned: true }).eq("id", note);
    await a.db.from("notes").update({ item_id: item.data!.id }).eq("id", note);
    const pinned = (await a.db.from("notes").select("pinned, updated_at").eq("id", note).single()).data!;
    expect(pinned).toEqual({ pinned: true, updated_at: before });
    await a.db.from("notes").update({ body: "A's private note, edited" }).eq("id", note);
    const edited = (await a.db.from("notes").select("updated_at").eq("id", note).single()).data!.updated_at;
    expect(Date.parse(edited)).toBeGreaterThan(Date.parse(before));
    // A caller cannot set the edited time itself.
    await a.db.from("notes").update({ updated_at: "2001-01-01T00:00:00Z" }).eq("id", note);
    expect((await a.db.from("notes").select("updated_at").eq("id", note).single()).data!.updated_at).toBe(edited);
    await a.db.from("notes").update({ body: "A's private note", pinned: false, item_id: null }).eq("id", note);
  });
  it("the tag is cleared, and the note kept, when its project is deleted", async () => {
    const gone = await a.db.from("projects").delete().eq("id", aProject);
    expect(gone.error).toBeNull();
    expect((await a.db.from("notes").select("body, project_id").eq("id", note)).data).toEqual([{ body: "A's private note", project_id: null }]);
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
    expect((await b.db.from("notes").update({ title: "B was here", kind: "later", pinned: true, project_id: bProject }).eq("id", note).select("id")).data).toEqual([]);
    expect((await a.db.from("notes").select("title, pinned").eq("id", note)).data).toEqual([{ title: null, pinned: false }]);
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
