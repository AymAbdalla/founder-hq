import "server-only";
import { logEvent } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { currentTimeZone } from "@/lib/time-zone";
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

  // Daily: the sample challenge with its must-dos and its dated ticks, then the rules. The ticks
  // are written as history (the fix window is the server's rule, not the database's).
  const c = seed.challenge;
  const challenge = await db
    .from("daily_challenges")
    .insert({ name: c.name, length_days: c.length_days, start_date: c.start_date, tracked_from: c.tracked_from, time_zone: c.time_zone })
    .select("id")
    .single();
  if (challenge.error) return fail("challenge", challenge.error);
  const mustDos = await db
    .from("daily_must_dos")
    .insert(c.mustDos.map((m) => ({ challenge_id: challenge.data.id, title: m.title, area: m.area, link: m.link, position: m.position, added_on: c.tracked_from })))
    .select("id, title");
  if (mustDos.error) return fail("must_dos", mustDos.error);
  const mustDoId = new Map(c.mustDos.map((m) => [m.key, mustDos.data.find((row) => row.title === m.title)?.id as string | undefined]));
  const ticks = c.ticks.flatMap((t) => {
    const id = mustDoId.get(t.must_do);
    return id ? [{ must_do_id: id, day: t.day }] : [];
  });
  const ticked = await db.from("daily_ticks").insert(ticks);
  if (ticked.error) return fail("ticks", ticked.error);
  const rules = await db.from("daily_rules").insert(seed.rules.map((r) => ({ area: r.area, body: r.body, position: r.position })));
  if (rules.error) return fail("rules", rules.error);
  return true;
}

export async function seedDemo(db: Db, today: string): Promise<boolean> {
  return writeDemoSeed(db, buildDemoSeed(today, await currentTimeZone()));
}

// Deletes everything the signed-in account owns (Daily, then items, then projects) and writes the
// sample again. It only ever deletes what the account's own row-level security lets it see.
// The caller has already checked that this is a demo account.
export async function resetDemoData(db: Db, today: string): Promise<boolean> {
  // Daily first: deleting a challenge takes its must-dos, ticks and pauses with it.
  const challenges = await db.from("daily_challenges").delete().not("id", "is", null);
  if (challenges.error) {
    logEvent("demo_reset_failed", { step: "challenges", code: challenges.error.code ?? "unknown" });
    return false;
  }
  const rules = await db.from("daily_rules").delete().not("id", "is", null);
  if (rules.error) {
    logEvent("demo_reset_failed", { step: "rules", code: rules.error.code ?? "unknown" });
    return false;
  }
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
