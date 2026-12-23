import { beforeAll, describe, expect, it } from "vitest";
import { newSignedInAccount, type TestAccount } from "../support/accounts";

// Slice 34: moving a task to another day on the calendar saves only its due date, and one
// account cannot move another's task (row-level security). Local Supabase.
let a: TestAccount;
let b: TestAccount;
let itemId: string;

beforeAll(async () => {
  a = await newSignedInAccount("move-a");
  b = await newSignedInAccount("move-b");
  const { data, error } = await a.db
    .from("items")
    .insert({ title: "Ship the menu", due_date: "2031-03-12", due_time: "09:30", priority: "high", notes: "keep me" })
    .select("id")
    .single();
  if (error) throw new Error(`A could not add its item: ${error.message}`);
  itemId = data.id;
});

describe("moving an item to another day", () => {
  it("changes only the due date; the time and everything else stay", async () => {
    const before = (await a.db.from("items").select("*").eq("id", itemId).single()).data!;
    const moved = await a.db.from("items").update({ due_date: "2031-03-14" }).eq("id", itemId).select("*").single();
    expect(moved.error).toBeNull();
    const after = moved.data!;
    expect(after.due_date).toBe("2031-03-14");
    expect(after.due_time).toBe("09:30:00");
    for (const key of ["title", "notes", "priority", "state", "done_at", "kind", "project_id", "ref_number"]) {
      expect(after[key], key).toEqual(before[key]);
    }
  });

  it("does not let B move A's item, and B cannot see it", async () => {
    const attempt = await b.db.from("items").update({ due_date: "2031-04-01" }).eq("id", itemId).select("id");
    expect(attempt.data ?? []).toEqual([]);
    expect((await b.db.from("items").select("id").eq("id", itemId)).data ?? []).toEqual([]);
    const still = await a.db.from("items").select("due_date").eq("id", itemId).single();
    expect(still.data!.due_date).toBe("2031-03-14");
  });
});
