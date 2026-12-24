import "server-only";
import { loadChallenges } from "@/lib/daily/data";
import { listProjects } from "@/lib/projects/data";
import { allRows } from "@/lib/supabase/all-rows";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { currentTimeZone } from "@/lib/time-zone";
import { achievementsFor, challengeRunDays, type Achievements, type StatsInput } from "./stats";

type ItemRow = StatsInput["items"][number];

// Only the seven columns the badges read, for every item of the account: no titles, notes or
// "waits on" links. Row-level security limits the rows to the signed-in account.
async function loadItemRows(): Promise<ItemRow[] | null> {
  const db = await createSupabaseServerClient();
  const { data, error } = await allRows<ItemRow>(
    (from, to) =>
      db.from("items").select("id, project_id, kind, priority, due_date, done_at, created_at", { count: "exact" }).order("created_at").order("id").range(from, to) as unknown as PromiseLike<{
        data: ItemRow[] | null;
        error: { code?: string } | null;
        count: number | null;
      }>,
  );
  return error ? null : data;
}

// Reads the signed-in account's own items, projects and Daily ticks and works the achievements
// out from them. Nothing is written. Returns null when the items or projects can't be loaded;
// Daily failing only leaves its two families at 0.
export async function loadAchievements(): Promise<Achievements | null> {
  const [items, projects, challenges, timeZone] = await Promise.all([loadItemRows(), listProjects(), loadChallenges(), currentTimeZone()]);
  if (items === null || !projects.ok) return null;
  const views = challenges.ok ? challenges.value : [];
  const challengeRuns = views.map((v) => challengeRunDays({ challenge: v.challenge, mustDos: v.mustDos, ticks: v.ticks, pauses: v.pauses, today: v.today }));
  return achievementsFor({ items, projects: projects.value, ticks: views.flatMap((v) => v.ticks), challengeRuns, timeZone });
}
