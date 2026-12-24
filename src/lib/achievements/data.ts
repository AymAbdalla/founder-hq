import "server-only";
import { loadChallenges } from "@/lib/daily/data";
import { listItems } from "@/lib/items/data";
import { listProjects } from "@/lib/projects/data";
import { currentTimeZone } from "@/lib/time-zone";
import { achievementsFor, type Achievements } from "./stats";

// Reads the signed-in account's own items, projects and Daily ticks (row-level security limits
// every query to that account) and works the achievements out from them. Nothing is written.
// Returns null when the items can't be loaded; Daily failing only leaves its two families at 0.
export async function loadAchievements(): Promise<Achievements | null> {
  const [items, projects, challenges, timeZone] = await Promise.all([listItems(), listProjects(), loadChallenges(), currentTimeZone()]);
  if (!items.ok || !projects.ok) return null;
  const views = challenges.ok ? challenges.value : [];
  const challengeBest = views.reduce((most, v) => Math.max(most, v.progress.daysDone, ...v.progress.attempts.map((a) => a.days)), 0);
  return achievementsFor({
    items: items.value,
    projects: projects.value,
    ticks: views.flatMap((v) => v.ticks),
    challengeBest,
    timeZone,
  });
}
