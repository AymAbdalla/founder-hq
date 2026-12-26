import { describe, expect, it } from "vitest";
import { findTool } from "@/lib/agents/tools";
import { canUndo, describeActivity, type ActivityLine } from "@/lib/items/activity";

// Plan slice 40b (spec P44, check 105): each line of a task's activity says who did what in
// plain words. Only a tool's change that has not been undone offers Undo.
const line = (over: Partial<ActivityLine>): ActivityLine => ({
  id: "1",
  at: "2031-03-12T09:00:00Z",
  actor: "me",
  label: null,
  action: "changed",
  field: "title",
  old_value: null,
  new_value: null,
  undone_at: null,
  ...over,
});
const says = (over: Partial<ActivityLine>) => {
  const d = describeActivity(line(over));
  return `${d.who} ${d.what}`;
};

describe("who", () => {
  it("names me, the tool's connection, or Founder HQ", () => {
    expect(says({ action: "added", field: null })).toBe("You added this task");
    expect(says({ actor: "agent", label: "Claude on a laptop", action: "added", field: null })).toBe("Claude on a laptop added this task");
    expect(says({ actor: "agent", label: null, action: "added", field: null })).toBe("An AI tool added this task");
    expect(says({ actor: "system", field: "state", old_value: "todo", new_value: "done" })).toBe("Founder HQ moved it to Done");
  });
});

describe("what", () => {
  it("says each kind of change in words", () => {
    expect(says({ field: "title", old_value: "Buy timber", new_value: "Buy treated timber" })).toBe("You renamed it from “Buy timber” to “Buy treated timber”");
    expect(says({ field: "notes", old_value: null, new_value: "Two coats" })).toBe("You added notes");
    expect(says({ field: "notes", old_value: "Two coats", new_value: "Two coats\n\nPrimer is in the shed" })).toBe("You added to the notes");
    expect(says({ field: "notes", old_value: "Two coats", new_value: "One coat" })).toBe("You changed the notes");
    expect(says({ field: "notes", old_value: "Two coats", new_value: null })).toBe("You cleared the notes");
    expect(says({ field: "state", old_value: "todo", new_value: "doing" })).toBe("You moved it to Doing");
    expect(says({ field: "priority", old_value: null, new_value: "high" })).toBe("You set the priority to High");
    expect(says({ field: "priority", old_value: "high", new_value: null })).toBe("You cleared the priority");
    expect(says({ field: "kind", old_value: "todo", new_value: "idea" })).toBe("You changed the kind to Idea");
    expect(says({ field: "due_date", old_value: null, new_value: "2031-03-12" })).toBe("You set the date to Mar 12, 2031");
    expect(says({ field: "due_date", old_value: "2031-03-12", new_value: null })).toBe("You cleared the date");
    expect(says({ field: "due_time", old_value: null, new_value: "09:30:00" })).toBe("You set the time to 09:30");
    expect(says({ field: "due_time", old_value: "09:30:00", new_value: null })).toBe("You cleared the time");
    expect(says({ field: "project_id", old_value: null, new_value: "3f0e8c1a-6b5d-4c2e-9a71-0d2f4b6c8e10" })).toBe("You moved it to another project");
    expect(says({ field: "project_id", old_value: "3f0e8c1a-6b5d-4c2e-9a71-0d2f4b6c8e10", new_value: null })).toBe("You moved it to the Inbox");
  });

  it("does not trust a value it does not know", () => {
    expect(says({ field: "state", new_value: "exploded" })).toBe("You changed the state");
    expect(says({ field: "priority", new_value: "<b>urgent</b>" })).toBe("You changed the priority");
  });

  it("shortens a very long title", () => {
    const d = describeActivity(line({ field: "title", old_value: "a".repeat(200), new_value: "b" }));
    expect(d.what.length).toBeLessThan(120);
    expect(d.what).toContain("…");
  });
});

describe("undo", () => {
  it("is offered only on a tool's line that has not been undone", () => {
    expect(canUndo(line({ actor: "agent" }))).toBe(true);
    expect(canUndo(line({ actor: "agent", undone_at: "2031-03-12T10:00:00Z" }))).toBe(false);
    expect(canUndo(line({ actor: "me" }))).toBe(false);
    expect(canUndo(line({ actor: "system" }))).toBe(false);
  });
});

describe("the add_note tool", () => {
  const args = (raw: Record<string, unknown>) => findTool("add_note")!.args(raw);
  it("needs the add level, counts as a change, and takes a reference and text", () => {
    expect(findTool("add_note")).toMatchObject({ level: "add", change: true, fn: "agent_add_note" });
    expect(args({ ref: "HQ-7", text: "  Primer is in the shed " })).toEqual({ ok: true, value: { p_ref: 7, p_text: "Primer is in the shed" } });
  });
  it("refuses a bad reference, empty text and text over 2,000 characters", () => {
    for (const raw of [{ text: "x" }, { ref: "seven", text: "x" }, { ref: "HQ-7" }, { ref: "HQ-7", text: "   " }, { ref: "HQ-7", text: 5 }, { ref: "HQ-7", text: "x".repeat(2001) }]) {
      expect(args(raw).ok, JSON.stringify(raw)).toBe(false);
    }
    expect(args({ ref: "HQ-7", text: "x".repeat(2000) }).ok).toBe(true);
  });
});
