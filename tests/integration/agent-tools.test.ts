import { beforeAll, describe, expect, it } from "vitest";
import { newSignedInAccount, type TestAccount } from "../support/accounts";
import { localSql, sqlRows, sqlText } from "../support/db";

// Plan slice 40a (docs/plans/agent-connection-and-assign.md; spec P40 to P42, checks 51 to 54):
// what a connected tool can read and add. Every function takes the connection, finds the
// account from it, and touches that account's rows only. Nothing here deletes.
let a: TestAccount;
let b: TestAccount;
let add: string; // a's connection, level "add"
let read: string; // a's connection, level "read"
let other: string; // b's connection
let shed: string;
let archived: string;
let bProject: string;
let bRef: number;

type Row = Record<string, unknown>;
const q = (sql: string) => sqlRows(sql);
const lit = (v: string | number | null) => (v === null ? "null" : typeof v === "number" ? String(v) : sqlText(v));
const refusal = (run: () => unknown): string => {
  try {
    run();
    return "allowed";
  } catch (error) {
    const e = error as { stderr?: Buffer; stdout?: Buffer };
    return `${e.stdout ?? ""}${e.stderr ?? ""}` || String(error);
  }
};
const find = (c: string, o: { project?: string | null; state?: string; text?: string | null; limit?: number } = {}) =>
  q(`select * from public.agent_find_tasks(${lit(c)}, ${lit(o.project ?? null)}, ${lit(o.state ?? "open")}, ${lit(o.text ?? null)}, ${o.limit ?? 50})`);
const get = (c: string, ref: number) => q(`select * from public.agent_get_task(${lit(c)}, ${ref})`);
const addTask = (c: string, o: { title: string; notes?: string | null; project?: string | null; kind?: string; priority?: string | null; due?: string | null }) =>
  q(`select * from public.agent_add_task(${lit(c)}, ${lit(o.title)}, ${lit(o.notes ?? null)}, ${lit(o.project ?? null)}, ${lit(o.kind ?? "todo")}, ${lit(o.priority ?? null)}, ${lit(o.due ?? null)})`);
const made = async (who: TestAccount, label: string, level: string) => {
  const r = await who.db.rpc("create_agent_connection", { p_label: label, p_agent: "claude", p_level: level, p_can_tick: false });
  expect(r.error).toBeNull();
  return (r.data as { id: string }[])[0].id;
};
const project = async (who: TestAccount, name: string, status = "active") => {
  const r = await who.db.from("projects").insert({ name, status }).select("id").single();
  expect(r.error).toBeNull();
  return r.data!.id as string;
};

beforeAll(async () => {
  a = await newSignedInAccount("tools-a");
  b = await newSignedInAccount("tools-b");
  add = await made(a, "Claude on a laptop", "add");
  read = await made(a, "Reader", "read");
  other = await made(b, "B's tool", "add");
  shed = await project(a, "Garden shed");
  archived = await project(a, "Old boat", "archived");
  bProject = await project(b, "B's secret project");
  const rows: Record<string, string>[] = [
    { title: "Buy timber", project_id: shed, priority: "high", notes: "Treated pine, 12 lengths" },
    { title: "Paint the door", project_id: shed, state: "doing" },
    { title: "Order hinges", project_id: shed, state: "done" },
    { title: "Call the council" },
  ];
  // One at a time, so each row keeps its own defaults and the references run 1 to 4 in order.
  for (const row of rows) expect((await a.db.from("items").insert(row)).error).toBeNull();
  const bItem = await b.db.from("items").insert({ title: "B's private task", project_id: bProject, notes: "B's private notes" }).select("ref_number").single();
  expect(bItem.error).toBeNull();
  bRef = bItem.data!.ref_number;
});

describe("finding tasks", () => {
  it("lists open tasks by reference, with project, state and priority, and no done ones", () => {
    const rows = find(add);
    expect(rows.map((r) => r.title).sort()).toEqual(["Buy timber", "Call the council", "Paint the door"]);
    expect(rows.find((r) => r.title === "Buy timber")).toMatchObject({ ref: "HQ-1", project: "Garden shed", state: "todo", priority: "high", kind: "todo" });
    expect(rows.find((r) => r.title === "Call the council")).toMatchObject({ project: null });
  });

  it("narrows by project, by state and by words in the title", () => {
    expect(find(add, { project: shed }).map((r) => r.title).sort()).toEqual(["Buy timber", "Paint the door"]);
    expect(find(add, { state: "done" }).map((r) => r.title)).toEqual(["Order hinges"]);
    expect(find(add, { state: "doing" }).map((r) => r.title)).toEqual(["Paint the door"]);
    expect(find(add, { state: "all" })).toHaveLength(4);
    expect(find(add, { text: "TIMBER" }).map((r) => r.title)).toEqual(["Buy timber"]);
    expect(find(add, { text: "100%_" })).toEqual([]);
    expect(find(add, { limit: 2 })).toHaveLength(2);
  });

  it("does not hand back notes in a list", () => {
    expect(Object.keys(find(add)[0])).not.toContain("notes");
  });

  it("refuses a state it does not know and a limit out of range", () => {
    expect(refusal(() => find(add, { state: "deleted" }))).toContain("bad_input");
    expect(refusal(() => find(add, { limit: 0 }))).toContain("bad_input");
    expect(refusal(() => find(add, { limit: 101 }))).toContain("bad_input");
  });

  it("works at the read level", () => {
    expect(find(read)).toHaveLength(3);
  });
});

describe("reading one task", () => {
  it("returns the task with its notes", () => {
    expect(get(add, 1)).toEqual([expect.objectContaining({ ref: "HQ-1", title: "Buy timber", notes: "Treated pine, 12 lengths", project: "Garden shed", state: "todo", added_by: null })]);
  });

  it("says not found for a reference that does not exist", () => {
    expect(refusal(() => get(add, 9999))).toContain("not_found");
  });
});

describe("adding a task", () => {
  it("adds it to the account, gives back its reference, and marks which connection added it", async () => {
    const [row] = addTask(add, { title: "  Measure the doorway  ", notes: "Twice", project: shed, priority: "low" });
    expect(row).toMatchObject({ ref: "HQ-5", title: "Measure the doorway" });
    const { data } = await a.db.from("items").select("title, notes, project_id, kind, state, priority, added_by_connection").eq("ref_number", 5).single();
    expect(data).toEqual({ title: "Measure the doorway", notes: "Twice", project_id: shed, kind: "todo", state: "todo", priority: "low", added_by_connection: add });
    expect(get(add, 5)[0]).toMatchObject({ added_by: "Claude on a laptop" });
  });

  it("goes to the Inbox when no project is named", async () => {
    const [row] = addTask(add, { title: "Loose thought", kind: "idea" });
    const { data } = await a.db.from("items").select("project_id, kind").eq("ref_number", Number(String(row.ref).slice(3))).single();
    expect(data).toEqual({ project_id: null, kind: "idea" });
  });

  it("is refused at the read level, and nothing is added", async () => {
    const before = (await a.db.from("items").select("id", { count: "exact", head: true })).count;
    expect(refusal(() => addTask(read, { title: "Should not exist" }))).toContain("level_too_low");
    expect((await a.db.from("items").select("id", { count: "exact", head: true })).count).toBe(before);
  });

  it("refuses an empty or over-long title, over-long notes, an unknown kind or priority, and control characters", () => {
    expect(refusal(() => addTask(add, { title: "   " }))).toContain("bad_input");
    expect(refusal(() => addTask(add, { title: "x".repeat(201) }))).toContain("bad_input");
    expect(refusal(() => addTask(add, { title: "ok", notes: "n".repeat(2001) }))).toContain("bad_input");
    expect(refusal(() => addTask(add, { title: "ok", kind: "epic" }))).toContain("bad_input");
    expect(refusal(() => addTask(add, { title: "ok", priority: "urgent" }))).toContain("bad_input");
    expect(refusal(() => addTask(add, { title: "ok", kind: "reminder" }))).toContain("bad_input");
    expect(refusal(() => q(`select * from public.agent_add_task(${lit(add)}, 'bell' || chr(7), null, null, 'todo', null, null)`))).toContain("bad_input");
    expect(addTask(add, { title: "x".repeat(200), notes: "n".repeat(2000) })).toHaveLength(1);
    expect(addTask(add, { title: "Renew the permit", kind: "reminder", due: "2031-03-12" })).toHaveLength(1);
  });

  it("refuses an archived project and a project that does not exist", () => {
    expect(refusal(() => addTask(add, { title: "ok", project: archived }))).toContain("archived_project");
    expect(refusal(() => addTask(add, { title: "ok", project: "00000000-0000-4000-8000-000000000001" }))).toContain("not_found");
  });

  it("stops after 20 changes in a minute", async () => {
    const c = await newSignedInAccount("tools-limit");
    const id = await made(c, "Busy tool", "add");
    localSql(`do $$ begin for i in 1..20 loop perform public.agent_add_task(${lit(id)}, 'task ' || i, null, null, 'todo', null, null); end loop; end $$`);
    expect(refusal(() => addTask(id, { title: "one too many" }))).toContain("slow_down");
    expect((await c.db.from("items").select("id", { count: "exact", head: true })).count).toBe(20);
  });
});

describe("two accounts", () => {
  it("a's tool never sees b's tasks, by list, by words or by reference", () => {
    expect(find(add, { state: "all", limit: 100 }).map((r) => r.title)).not.toContain("B's private task");
    expect(find(add, { text: "private" })).toEqual([]);
    // b's task has a reference number a also uses: a gets its own task, never b's.
    const mine = get(add, bRef);
    expect(mine[0].title).not.toBe("B's private task");
    expect(JSON.stringify(mine)).not.toContain("B's private");
  });

  it("a's tool cannot add to or search b's project: it is not found", async () => {
    expect(refusal(() => addTask(add, { title: "planted", project: bProject }))).toContain("not_found");
    expect(refusal(() => find(add, { project: bProject }))).toContain("not_found");
    expect((await b.db.from("items").select("title")).data!.map((r: Row) => r.title)).toEqual(["B's private task"]);
  });

  it("b's tool sees only b's", () => {
    expect(find(other, { state: "all" }).map((r) => r.title)).toEqual(["B's private task"]);
  });
});

describe("who can reach these", () => {
  it("a signed-in account cannot run the tool functions itself", async () => {
    expect((await a.db.rpc("agent_find_tasks", { p_connection: add, p_project: null, p_state: "open", p_text: null, p_limit: 5 })).error).not.toBeNull();
    expect((await a.db.rpc("agent_get_task", { p_connection: add, p_ref: 1 })).error).not.toBeNull();
    expect((await a.db.rpc("agent_add_task", { p_connection: add, p_title: "x", p_notes: null, p_project: null, p_kind: "todo", p_priority: null, p_due_date: null })).error).not.toBeNull();
  });

  it("a signed-in account cannot mark its own task as added by a tool, or change the mark", async () => {
    const planted = await a.db.from("items").insert({ title: "Mine, by hand", added_by_connection: other }).select("added_by_connection").single();
    expect(planted.data?.added_by_connection ?? null).toBeNull();
    await a.db.from("items").update({ added_by_connection: null }).eq("ref_number", 5);
    expect((await a.db.from("items").select("added_by_connection").eq("ref_number", 5).single()).data!.added_by_connection).toBe(add);
  });

  it("a disconnected tool is refused", async () => {
    const id = await made(a, "Soon gone", "add");
    expect((await a.db.rpc("disconnect_agent", { p_id: id })).data).toBe(true);
    expect(refusal(() => find(id))).toContain("not_connected");
    expect(refusal(() => addTask(id, { title: "late" }))).toContain("not_connected");
  });

  it("there is no function that deletes or archives for a tool", () => {
    const names = q(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and proname like 'agent\\_%'`).map((r) => String(r.proname));
    expect(names.filter((n) => /delete|remove|archive|drop/.test(n))).toEqual([]);
  });
});
