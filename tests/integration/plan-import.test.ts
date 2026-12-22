import { beforeAll, describe, expect, it } from "vitest";
import { saveImport, existingKeys, withKeys, type Target } from "@/lib/import/data";
import { parsePlan } from "@/lib/import/plan";
import { newSignedInAccount, type TestAccount } from "../support/accounts";

// Plan slice 29: importing a plan twice adds each line once, accounts never share imports, and
// nobody can import into another account's project. Local Supabase.
let a: TestAccount;
let b: TestAccount;
let projectA: string;
const inbox: Target = { key: "inbox", projectId: null, name: "the Inbox", href: "/inbox" };

const PLAN = ["# Plan", "## Slices", "- [ ] Write the intro", "- [ ] Draw the **logo**", "- [x] Already finished", "- [ ] write the intro"].join("\n");

function lines(text: string) {
  const parsed = parsePlan(text);
  if (!parsed.ok) throw new Error(parsed.message);
  return parsed.items;
}

async function run(who: TestAccount, target: Target, text: string, file: string | null = "PLAN.md") {
  const keyed = withKeys(target, lines(text));
  const known = await existingKeys(keyed.map((i) => i.key), who.db);
  if (!known.ok) throw new Error(known.message);
  const fresh = keyed.filter((i) => !known.value.has(i.key));
  const saved = await saveImport(target, fresh, file, who.db);
  if (!saved.ok) throw new Error(saved.message);
  return { added: saved.value, skipped: keyed.length - fresh.length };
}

const itemsOf = async (who: TestAccount) => (await who.db.from("items").select("title, kind, notes, due_date, project_id, state, import_key")).data ?? [];

beforeAll(async () => {
  a = await newSignedInAccount("import-a");
  b = await newSignedInAccount("import-b");
  const made = await a.db.from("projects").insert({ name: "Import target" }).select("id").single();
  projectA = made.data!.id;
});

describe("plan import", () => {
  it("adds the lines as dated-nothing to-dos with a note saying where they came from", async () => {
    expect(await run(a, inbox, PLAN)).toEqual({ added: 2, skipped: 0 });
    const rows = await itemsOf(a);
    expect(rows.map((r) => r.title).sort()).toEqual(["Draw the logo", "Write the intro"]);
    for (const r of rows) expect(r).toMatchObject({ kind: "todo", due_date: null, project_id: null, state: "todo", notes: "Imported from PLAN.md › Slices" });
  });

  it("adds nothing the second time, and only the new line when one is added", async () => {
    expect(await run(a, inbox, PLAN)).toEqual({ added: 0, skipped: 2 });
    expect(await run(a, inbox, `${PLAN}\n- [ ] A brand new line`)).toEqual({ added: 1, skipped: 2 });
    expect(await itemsOf(a)).toHaveLength(3);
  });

  it("is not caught out by a second save of the same lines at the same moment", async () => {
    const target: Target = { ...inbox, key: "inbox" };
    const keyed = withKeys(target, lines("- [ ] Race one\n- [ ] Race two"));
    const [x, y] = await Promise.all([saveImport(target, keyed, null, a.db), saveImport(target, keyed, null, a.db)]);
    expect(x.ok && y.ok).toBe(true);
    const total = (x.ok ? x.value : 0) + (y.ok ? y.value : 0);
    expect(total).toBe(2);
    expect((await itemsOf(a)).filter((r) => r.title.startsWith("Race"))).toHaveLength(2);
  });

  it("keeps the same line in the Inbox and in a project apart", async () => {
    const project: Target = { key: projectA, projectId: projectA, name: "Import target", href: `/projects/${projectA}` };
    expect(await run(a, project, PLAN)).toEqual({ added: 2, skipped: 0 });
    expect(await run(a, project, PLAN)).toEqual({ added: 0, skipped: 2 });
  });

  it("lets a later import add a line again once its item was deleted", async () => {
    await a.db.from("items").delete().eq("title", "Draw the logo").is("project_id", null);
    expect(await run(a, inbox, PLAN)).toEqual({ added: 1, skipped: 1 });
  });

  it("gives another account its own items and never shows it the first account's", async () => {
    expect(await itemsOf(b)).toEqual([]);
    expect(await run(b, inbox, PLAN)).toEqual({ added: 2, skipped: 0 });
    const mine = await itemsOf(b);
    expect(mine).toHaveLength(2);
    const known = await existingKeys(withKeys(inbox, lines("- [ ] A brand new line")).map((i) => i.key), b.db);
    expect(known.ok && known.value.size).toBe(0);
  });

  it("refuses to import into another account's project", async () => {
    const stolen: Target = { key: projectA, projectId: projectA, name: "Import target", href: "/" };
    const keyed = withKeys(stolen, lines("- [ ] Sneaky line"));
    const saved = await saveImport(stolen, keyed, null, b.db);
    expect(saved.ok).toBe(false);
    expect((await itemsOf(b)).some((r) => r.title === "Sneaky line")).toBe(false);
    expect((await itemsOf(a)).some((r) => r.title === "Sneaky line")).toBe(false);
  });
});
