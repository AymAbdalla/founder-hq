import { describe, expect, it } from "vitest";
import { TOOLS, findTool } from "@/lib/agents/tools";

// Plan slice 40a: what a tool may send for each thing it can do. Anything not on the list is
// refused in words before the database is asked, and an account, level or connection a tool
// names for itself never reaches the database.
const args = (name: string, raw: Record<string, unknown>) => findTool(name)!.args(raw);
const PROJECT = "3f0e8c1a-6b5d-4c2e-9a71-0d2f4b6c8e10";

describe("the tool list", () => {
  it("is exactly these, and none deletes", () => {
    expect(TOOLS.map((t) => t.name)).toEqual(["list_projects", "find_tasks", "get_task", "add_task", "add_note"]);
    expect(TOOLS.filter((t) => /delete|remove|archive/i.test(`${t.name} ${t.fn}`))).toEqual([]);
  });

  it("reading needs the read level, adding needs the add level and counts as a change", () => {
    expect(TOOLS.map((t) => [t.name, t.level, t.change])).toEqual([
      ["list_projects", "read", false],
      ["find_tasks", "read", false],
      ["get_task", "read", false],
      ["add_task", "add", true],
      ["add_note", "add", true],
    ]);
  });

  it("every tool's form refuses extra fields", () => {
    for (const t of TOOLS) expect(t.inputSchema.additionalProperties).toBe(false);
  });
});

describe("find_tasks", () => {
  it("defaults to open tasks, 50 at most", () => {
    expect(args("find_tasks", {})).toEqual({ ok: true, value: { p_project: null, p_state: "open", p_text: null, p_limit: 50 } });
  });

  it("passes a project, state, words and limit through", () => {
    expect(args("find_tasks", { project_id: PROJECT, state: "done", text: " timber ", limit: 5 })).toEqual({
      ok: true,
      value: { p_project: PROJECT, p_state: "done", p_text: "timber", p_limit: 5 },
    });
  });

  it("refuses a made-up state, a project that is not an id, and a limit out of range", () => {
    for (const raw of [{ state: "deleted" }, { project_id: "Garden shed" }, { project_id: 7 }, { limit: 0 }, { limit: 101 }, { limit: 2.5 }, { limit: "5" }, { text: 5 }, { text: "x".repeat(201) }]) {
      expect(args("find_tasks", raw).ok, JSON.stringify(raw)).toBe(false);
    }
  });
});

describe("get_task", () => {
  it("takes HQ-12, hq-12 or 12", () => {
    for (const ref of ["HQ-12", "hq-12", " HQ-12 ", "12", 12]) expect(args("get_task", { ref }), String(ref)).toEqual({ ok: true, value: { p_ref: 12 } });
  });

  it("refuses anything else", () => {
    for (const ref of [undefined, "", "HQ-", "HQ-0", "HQ-1.5", "HQ-12; drop", "twelve", -3, 0, 1.5, "99999999999", null, {}]) {
      expect(args("get_task", { ref }).ok, String(ref)).toBe(false);
    }
  });
});

describe("add_task", () => {
  it("needs only a title, and fills in the rest", () => {
    expect(args("add_task", { title: "Buy timber" })).toEqual({
      ok: true,
      value: { p_title: "Buy timber", p_notes: null, p_project: null, p_kind: "todo", p_priority: null, p_due_date: null },
    });
  });

  it("passes every field through, trimmed", () => {
    expect(args("add_task", { title: "  Renew the permit ", notes: "At the town hall", project_id: PROJECT, kind: "reminder", priority: "high", due_date: "2031-03-12" })).toEqual({
      ok: true,
      value: { p_title: "Renew the permit", p_notes: "At the town hall", p_project: PROJECT, p_kind: "reminder", p_priority: "high", p_due_date: "2031-03-12" },
    });
  });

  it("drops an account, level or connection the tool names for itself", () => {
    const made = args("add_task", { title: "ok", account_id: PROJECT, p_connection: PROJECT, level: "work", added_by_connection: PROJECT });
    expect(made).toEqual({ ok: true, value: { p_title: "ok", p_notes: null, p_project: null, p_kind: "todo", p_priority: null, p_due_date: null } });
  });

  it("refuses a missing, empty or too-long title, long notes, and values not on the lists, each in words", () => {
    const bad: Record<string, unknown>[] = [
      {},
      { title: "   " },
      { title: 5 },
      { title: "x".repeat(201) },
      { title: "ok", notes: "n".repeat(2001) },
      { title: "ok", notes: 5 },
      { title: "ok", kind: "epic" },
      { title: "ok", priority: "urgent" },
      { title: "ok", due_date: "12 March" },
      { title: "ok", due_date: "2031-02-30" },
      { title: "ok", project_id: "Garden shed" },
      { title: "ok", kind: "reminder" },
    ];
    for (const raw of bad) {
      const r = args("add_task", raw);
      expect(r.ok, JSON.stringify(raw)).toBe(false);
      if (!r.ok) expect(r.message.length).toBeGreaterThan(10);
    }
    expect(args("add_task", { title: "x".repeat(200), notes: "n".repeat(2000) }).ok).toBe(true);
  });
});
