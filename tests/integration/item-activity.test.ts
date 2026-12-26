import { beforeAll, describe, expect, it } from "vitest";
import { anonymousClient, newSignedInAccount, type TestAccount } from "../support/accounts";
import { localSql, sqlRows, sqlText } from "../support/db";

// Plan slice 40b (docs/plans/agent-connection-and-assign.md; spec P44, P72, check 105): every
// change to a task is listed with who made it (me, a named tool, or HQ itself), and a tool's
// change can be undone. The list is written by the database, so no request can skip or fake it.
let a: TestAccount;
let b: TestAccount;
let tool: string;
let bTool: string;

type Row = Record<string, unknown>;
const made = async (who: TestAccount, label: string) => {
  const r = await who.db.rpc("create_agent_connection", { p_label: label, p_agent: "claude", p_level: "add", p_can_tick: false });
  expect(r.error).toBeNull();
  return (r.data as { id: string }[])[0].id;
};
const refusal = (run: () => unknown): string => {
  try {
    run();
    return "allowed";
  } catch (error) {
    const e = error as { stderr?: Buffer; stdout?: Buffer };
    return `${e.stdout ?? ""}${e.stderr ?? ""}` || String(error);
  }
};
const newItem = async (who: TestAccount, fields: Row) => {
  const r = await who.db.from("items").insert(fields).select("id, ref_number").single();
  expect(r.error).toBeNull();
  return r.data as { id: string; ref_number: number };
};
const activity = async (who: TestAccount, item: string) => {
  const r = await who.db.from("item_activity").select("id, actor, connection_id, action, field, old_value, new_value, undone_at").eq("item_id", item).order("seq");
  expect(r.error).toBeNull();
  return r.data as { id: string; actor: string; connection_id: string | null; action: string; field: string | null; old_value: string | null; new_value: string | null; undone_at: string | null }[];
};
const addNote = (c: string, ref: number, text: string) => sqlRows(`select * from public.agent_add_note(${sqlText(c)}, ${ref}, ${sqlText(text)})`);
const agentAdd = (c: string, title: string) => Number(String(sqlRows(`select ref from public.agent_add_task(${sqlText(c)}, ${sqlText(title)}, null, null, 'todo', null, null)`)[0].ref).slice(3));
const undo = (who: TestAccount, id: string) => who.db.rpc("undo_item_activity", { p_id: id });

beforeAll(async () => {
  a = await newSignedInAccount("activity-a");
  b = await newSignedInAccount("activity-b");
  tool = await made(a, "Claude on a laptop");
  bTool = await made(b, "B's tool");
});

describe("what gets listed", () => {
  it("my own add and my own changes, one line per field, with the old and new value", async () => {
    const item = await newItem(a, { title: "Buy timber" });
    expect((await a.db.from("items").update({ title: "Buy treated timber", priority: "high" }).eq("id", item.id)).error).toBeNull();
    expect((await a.db.from("items").update({ state: "doing" }).eq("id", item.id)).error).toBeNull();
    const rows = await activity(a, item.id);
    expect(rows.map((r) => [r.actor, r.action, r.field, r.old_value, r.new_value])).toEqual([
      ["me", "added", null, null, null],
      ["me", "changed", "title", "Buy timber", "Buy treated timber"],
      ["me", "changed", "priority", null, "high"],
      ["me", "changed", "state", "todo", "doing"],
    ]);
  });

  it("a save that changes nothing adds no line", async () => {
    const item = await newItem(a, { title: "Same again" });
    expect((await a.db.from("items").update({ title: "Same again" }).eq("id", item.id)).error).toBeNull();
    expect(await activity(a, item.id)).toHaveLength(1);
  });

  it("a task a tool adds is listed as added by that tool", async () => {
    const ref = agentAdd(tool, "Added by the tool");
    const { data } = await a.db.from("items").select("id").eq("ref_number", ref).single();
    expect((await activity(a, data!.id)).map((r) => [r.actor, r.connection_id, r.action])).toEqual([["agent", tool, "added"]]);
  });

  it("a note a tool adds is listed under the tool's connection, and the notes grow", async () => {
    const item = await newItem(a, { title: "Paint the door", notes: "Two coats" });
    expect(addNote(tool, item.ref_number, "Primer is in the shed")).toEqual([{ ref: `HQ-${item.ref_number}` }]);
    expect((await a.db.from("items").select("notes").eq("id", item.id).single()).data!.notes).toBe("Two coats\n\nPrimer is in the shed");
    const last = (await activity(a, item.id)).at(-1)!;
    expect(last).toMatchObject({ actor: "agent", connection_id: tool, action: "changed", field: "notes", old_value: "Two coats", new_value: "Two coats\n\nPrimer is in the shed" });
  });

  it("a change made by HQ's own server, with nobody signed in, is listed as HQ's", async () => {
    const item = await newItem(a, { title: "Ticked by a merge" });
    localSql(`update public.items set state = 'done' where id = ${sqlText(item.id)}`);
    expect((await activity(a, item.id)).at(-1)).toMatchObject({ actor: "system", connection_id: null, field: "state", new_value: "done" });
  });

  it("keeps the newest 200 lines of a task and drops older ones", async () => {
    const item = await newItem(a, { title: "Busy task" });
    localSql(`do $$ begin for i in 1..205 loop update public.items set title = 'Busy task ' || i where id = ${sqlText(item.id)}; end loop; end $$`);
    const rows = await activity(a, item.id);
    expect(rows).toHaveLength(200);
    expect(rows.at(-1)!.new_value).toBe("Busy task 205");
  });
});

// How much the list may hold. A line of mine or of HQ's keeps a short piece of the old and new
// text: it is only ever read back as words such as "changed the notes". A tool's line keeps the
// whole text, because Undo puts it back.
describe("how much text a line keeps", () => {
  const long = (letter: string, n: number) => letter.repeat(n);

  it("my change to long notes keeps at most 200 characters of the old and the new text", async () => {
    const item = await newItem(a, { title: "Long notes", notes: long("a", 9000) });
    expect((await a.db.from("items").update({ notes: long("b", 9000) }).eq("id", item.id)).error).toBeNull();
    const last = (await activity(a, item.id)).at(-1)!;
    expect(last).toMatchObject({ actor: "me", field: "notes" });
    expect(last.old_value).toBe(long("a", 200));
    expect(last.new_value).toBe(long("b", 200));
    // The task itself keeps every character.
    expect((await a.db.from("items").select("notes").eq("id", item.id).single()).data!.notes).toHaveLength(9000);
  });

  it("short text is kept whole, and a cleared field is still empty", async () => {
    const item = await newItem(a, { title: "Short notes", notes: "Two coats" });
    expect((await a.db.from("items").update({ notes: null }).eq("id", item.id)).error).toBeNull();
    expect((await activity(a, item.id)).at(-1)).toMatchObject({ field: "notes", old_value: "Two coats", new_value: null });
  });

  it("the short pieces still tell adding to long notes from changing them", async () => {
    const before = long("a", 500);
    const added = await newItem(a, { title: "Added to", notes: before });
    expect((await a.db.from("items").update({ notes: `${before} and more` }).eq("id", added.id)).error).toBeNull();
    const grew = (await activity(a, added.id)).at(-1)!;
    expect(grew.new_value!.startsWith(grew.old_value!)).toBe(true);

    // Changed far past the first 200 characters: the two pieces must not look like an addition.
    const changed = await newItem(a, { title: "Changed late", notes: before });
    expect((await a.db.from("items").update({ notes: `${long("a", 300)}${long("z", 200)}` }).eq("id", changed.id)).error).toBeNull();
    const edit = (await activity(a, changed.id)).at(-1)!;
    expect(edit.old_value!.length).toBeLessThanOrEqual(200);
    expect(edit.new_value!.length).toBeLessThanOrEqual(200);
    expect(edit.new_value!.startsWith(edit.old_value!)).toBe(false);
  });

  it("HQ's own change keeps a short piece too", async () => {
    const item = await newItem(a, { title: "Changed by HQ", notes: long("c", 3000) });
    localSql(`update public.items set notes = repeat('d', 3000) where id = ${sqlText(item.id)}`);
    const last = (await activity(a, item.id)).at(-1)!;
    expect(last).toMatchObject({ actor: "system", old_value: long("c", 200), new_value: long("d", 200) });
  });

  it("a tool's line keeps the whole text, and Undo puts every character back", async () => {
    const before = long("e", 6000);
    const item = await newItem(a, { title: "Tool on long notes", notes: before });
    addNote(tool, item.ref_number, long("f", 1500));
    const line = (await activity(a, item.id)).at(-1)!;
    expect(line.old_value).toBe(before);
    expect(line.new_value).toHaveLength(6000 + 2 + 1500);
    expect((await undo(a, line.id)).data).toBe("undone");
    expect((await a.db.from("items").select("notes").eq("id", item.id).single()).data!.notes).toBe(before);
  });

  it("a demo account keeps the newest 20 lines of a task, and its edits still save", async () => {
    const demo = anonymousClient();
    expect((await demo.auth.signInAnonymously()).error).toBeNull();
    const made = await demo.from("items").insert({ title: "Demo task", notes: long("g", 9000) }).select("id").single();
    expect(made.error).toBeNull();
    for (let i = 1; i <= 25; i++) expect((await demo.from("items").update({ title: `Demo task ${i}`, notes: long(i % 2 ? "h" : "g", 9000) }).eq("id", made.data!.id)).error).toBeNull();
    const rows = (await demo.from("item_activity").select("field, old_value, new_value").eq("item_id", made.data!.id).order("seq")).data!;
    expect(rows).toHaveLength(20);
    expect(rows.at(-1)).toMatchObject({ field: "notes", new_value: long("h", 200) });
    const kept = sqlRows(`select coalesce(sum(octet_length(coalesce(old_value, '')) + octet_length(coalesce(new_value, ''))), 0)::int as bytes from public.item_activity where item_id = ${sqlText(made.data!.id)}`);
    expect(Number(kept[0].bytes)).toBeLessThanOrEqual(20 * 400);
  });
});

describe("the add_note tool", () => {
  it("refuses empty or over-long text, notes that would pass 10,000 characters, and an unknown task", async () => {
    const item = await newItem(a, { title: "Nearly full", notes: "n".repeat(9990) });
    expect(refusal(() => addNote(tool, item.ref_number, "   "))).toContain("bad_input");
    expect(refusal(() => addNote(tool, item.ref_number, "x".repeat(2001)))).toContain("bad_input");
    expect(refusal(() => addNote(tool, item.ref_number, "x".repeat(20)))).toContain("bad_input");
    expect(refusal(() => addNote(tool, 99999, "hello"))).toContain("not_found");
    expect((await a.db.from("items").select("notes").eq("id", item.id).single()).data!.notes).toHaveLength(9990);
  });

  it("is refused at the read level and for a signed-in account calling it directly", async () => {
    const item = await newItem(a, { title: "Read only here" });
    const r = await a.db.rpc("create_agent_connection", { p_label: "Reader", p_agent: "claude", p_level: "read", p_can_tick: false });
    expect(refusal(() => addNote((r.data as { id: string }[])[0].id, item.ref_number, "hello"))).toContain("level_too_low");
    expect((await a.db.rpc("agent_add_note", { p_connection: tool, p_ref: item.ref_number, p_text: "hello" })).error).not.toBeNull();
  });

  it("cannot reach another account's task by its reference", async () => {
    const mine = await newItem(b, { title: "B's private task", notes: "B's notes" });
    // a's tool names the same reference number: it gets a's task or nothing, never b's.
    refusal(() => addNote(tool, mine.ref_number, "planted"));
    expect((await b.db.from("items").select("notes").eq("id", mine.id).single()).data!.notes).toBe("B's notes");
  });
});

describe("undo", () => {
  it("puts back the text from before a tool's change, marks the line undone, and lists the undo as mine", async () => {
    const item = await newItem(a, { title: "Fix the gate", notes: "Hinge is loose" });
    addNote(tool, item.ref_number, "Bought new hinges");
    const line = (await activity(a, item.id)).at(-1)!;
    const done = await undo(a, line.id);
    expect(done.error).toBeNull();
    expect(done.data).toBe("undone");
    expect((await a.db.from("items").select("notes").eq("id", item.id).single()).data!.notes).toBe("Hinge is loose");
    const rows = await activity(a, item.id);
    expect(rows.find((r) => r.id === line.id)!.undone_at).not.toBeNull();
    expect(rows.at(-1)).toMatchObject({ actor: "me", field: "notes", old_value: "Hinge is loose\n\nBought new hinges", new_value: "Hinge is loose" });
    expect((await undo(a, line.id)).data).toBe("already");
  });

  it("leaves the task alone when I have changed that field since", async () => {
    const item = await newItem(a, { title: "Order paint", notes: "White" });
    addNote(tool, item.ref_number, "Two litres");
    const line = (await activity(a, item.id)).at(-1)!;
    expect((await a.db.from("items").update({ notes: "Cream, not white" }).eq("id", item.id)).error).toBeNull();
    expect((await undo(a, line.id)).data).toBe("changed_since");
    expect((await a.db.from("items").select("notes").eq("id", item.id).single()).data!.notes).toBe("Cream, not white");
    expect((await activity(a, item.id)).find((r) => r.id === line.id)!.undone_at).toBeNull();
  });

  it("removes a task a tool added", async () => {
    const ref = agentAdd(tool, "Not wanted");
    const { data } = await a.db.from("items").select("id").eq("ref_number", ref).single();
    const line = (await activity(a, data!.id))[0];
    expect((await undo(a, line.id)).data).toBe("removed");
    expect((await a.db.from("items").select("id").eq("ref_number", ref)).data).toEqual([]);
  });

  it("does not undo my own changes or HQ's", async () => {
    const item = await newItem(a, { title: "Mine" });
    await a.db.from("items").update({ title: "Still mine" }).eq("id", item.id);
    const rows = await activity(a, item.id);
    for (const r of rows) expect((await undo(a, r.id)).data).toBe("not_found");
    expect((await a.db.from("items").select("title").eq("id", item.id).single()).data!.title).toBe("Still mine");
  });
});

describe("two accounts, and who can write the list", () => {
  it("b sees none of a's lines and cannot undo them", async () => {
    const item = await newItem(a, { title: "A's task", notes: "A's notes" });
    addNote(tool, item.ref_number, "A's tool note");
    const line = (await activity(a, item.id)).at(-1)!;
    expect((await b.db.from("item_activity").select("id").eq("item_id", item.id)).data).toEqual([]);
    expect((await b.db.from("item_activity").select("id").eq("id", line.id)).data).toEqual([]);
    expect((await undo(b, line.id)).data).toBe("not_found");
    expect((await a.db.from("items").select("notes").eq("id", item.id).single()).data!.notes).toBe("A's notes\n\nA's tool note");
  });

  it("a signed-in account cannot add, change or delete lines itself", async () => {
    const item = await newItem(a, { title: "Tamper" });
    const [line] = await activity(a, item.id);
    expect((await a.db.from("item_activity").insert({ account_id: a.id, item_id: item.id, actor: "agent", connection_id: tool, action: "added" })).error).not.toBeNull();
    await a.db.from("item_activity").update({ actor: "agent" }).eq("id", line.id);
    await a.db.from("item_activity").delete().eq("id", line.id);
    expect((await activity(a, item.id)).map((r) => r.actor)).toEqual(["me"]);
  });

  it("a signed-in account cannot pass its own change off as a tool's", async () => {
    const item = await newItem(a, { title: "Forged" });
    // The only way in for a browser is the data address; it has no way to set the marker the
    // tool functions use, and even a marker set by a signed-in request is ignored.
    localSql(`do $$ begin
      perform set_config('request.jwt.claims', json_build_object('sub', ${sqlText(a.id)}, 'role', 'authenticated')::text, true);
      perform set_config('hq.agent_connection', ${sqlText(bTool)}, true);
      update public.items set title = 'Forged again' where id = ${sqlText(item.id)};
    end $$`);
    expect((await activity(a, item.id)).at(-1)).toMatchObject({ actor: "me", connection_id: null });
  });

  it("deleting a task deletes its lines", async () => {
    const item = await newItem(a, { title: "Short lived" });
    expect((await a.db.from("items").delete().eq("id", item.id)).error).toBeNull();
    expect(sqlRows(`select 1 from public.item_activity where item_id = ${sqlText(item.id)}`)).toEqual([]);
  });

  it("the list has row-level security on", () => {
    expect(sqlRows(`select relrowsecurity from pg_class where oid = 'public.item_activity'::regclass`)).toEqual([{ relrowsecurity: true }]);
  });
});
