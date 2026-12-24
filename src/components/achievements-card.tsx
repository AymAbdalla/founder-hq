import { AppLink } from "@/components/app-link";
import { loadAchievements } from "@/lib/achievements/data";
import type { Achievements } from "@/lib/achievements/stats";

// Loading never throws: a failure means "draw nothing".
async function load(): Promise<Achievements | null> {
  try {
    return await loadAchievements();
  } catch {
    return null;
  }
}

// The compact Achievements card on Today: one link to /achievements with how many are earned
// and the closest one still to earn. If the data can't be loaded it draws nothing.
export async function AchievementsCard(): Promise<React.ReactNode> {
  const data = await load();
  if (data === null) return null;
  const next = data.closest;
  return (
    <AppLink href="/achievements" className="dcard acard">
      <span className="dcard-title">Achievements</span>
      <span className="dcard-line">
        <span className="dcard-name">
          {data.earned} of {data.total} earned
        </span>
        {next && (
          <span className="dcard-detail">
            Next: {next.title} · {Math.min(next.value, next.target)} of {next.target}
          </span>
        )}
      </span>
    </AppLink>
  );
}
