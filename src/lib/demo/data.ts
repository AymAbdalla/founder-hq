import "server-only";
import { logEvent } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildDemoSeed, type DemoSeed } from "./seed";

type Db = Awaited<ReturnType<typeof createSupabaseServerClient>>;

// Writes the sample as the signed-in demo account itself, through the same client every page
// uses, so row-level security applies and no master key is involved. Returns false on any
// failure, with only an error code logged.
export async function writeDemoSeed(db: Db, seed: DemoSeed): Promise<boolean> {
  const fail = (step: string, error: { code?: string }) => {
    logEvent("demo_seed_failed", { step, code: error.code ?? "unknown" });
    return false;
  };

  const projects = await db
    .from("projects")
    .insert(seed.projects.map((p) => ({ name: p.name, kind: p.kind, summary: p.summary, color: p.color })))
    .select("id, name");
  if (projects.error) return fail("projects", projects.error);
  const projectId = new Map(seed.projects.map((p) => [p.key, projects.data.find((row) => row.name === p.name)?.id as string | undefined]));

  const items = await db
    .from("items")
    .insert(
      seed.items.map((i) => ({
        project_id: i.project ? (projectId.get(i.project) ?? null) : null,
        kind: i.kind,
        title: i.title,
        notes: i.notes,
        priority: i.priority,
        // A done item gets its state from its finish time (the database keeps the two in step).
        ...(i.state === "done" ? { done_at: i.done_at } : { state: i.state }),
        due_date: i.due_date,
        due_time: i.due_time,
      })),
    )
    .select("id, title");
  if (items.error) return fail("items", items.error);
  const itemId = new Map(seed.items.map((i) => [i.key, items.data.find((row) => row.title === i.title)?.id as string | undefined]));

  const links = seed.waits.flatMap((w) => {
    const item_id = itemId.get(w.item);
    const waits_on_id = itemId.get(w.on);
    return item_id && waits_on_id ? [{ item_id, waits_on_id }] : [];
  });
  if (links.length > 0) {
    const waits = await db.from("item_waits").insert(links);
    if (waits.error) return fail("waits", waits.error);
  }
  return true;
}

export async function seedDemo(db: Db, today: string): Promise<boolean> {
  return writeDemoSeed(db, buildDemoSeed(today));
}

// Deletes everything the signed-in account owns (items first, then projects) and writes the
// sample again. It only ever deletes what the account's own row-level security lets it see.
// The caller has already checked that this is a demo account.
export async function resetDemoData(db: Db, today: string): Promise<boolean> {
  // Row-level security limits both deletes to the caller's own rows; the filter is only there
  // because the client refuses a delete with no filter.
  const items = await db.from("items").delete().not("id", "is", null);
  if (items.error) {
    logEvent("demo_reset_failed", { step: "items", code: items.error.code ?? "unknown" });
    return false;
  }
  const projects = await db.from("projects").delete().not("id", "is", null);
  if (projects.error) {
    logEvent("demo_reset_failed", { step: "projects", code: projects.error.code ?? "unknown" });
    return false;
  }
  return seedDemo(db, today);
}
