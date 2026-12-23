import { AppLink } from "@/components/app-link";
import { loadChallenges, type ChallengeView } from "@/lib/daily/data";
import { dayText, plural, todayText } from "@/lib/daily/format";

const MAX_LINES = 3;

function line(view: ChallengeView): string {
  const { progress, challenge } = view;
  const day = dayText(progress, challenge.length_days, challenge.start_date);
  return progress.status === "active" ? `${day} · ${todayText(progress)}` : day;
}

// Loading never throws: a failure means "draw nothing".
async function loadRunning(): Promise<ChallengeView[] | null> {
  try {
    const loaded = await loadChallenges();
    if (!loaded.ok) return null;
    return loaded.value.filter((v) => ["active", "paused", "upcoming"].includes(v.progress.status));
  } catch {
    return null;
  }
}

// The compact Daily card on Today (plan slice 35): one link to /daily, one line per running
// challenge (its name, the day, and today's ticks), at most three, then "+N more". With no
// challenge it is one quiet line. If the data can't be loaded it draws nothing.
export async function DailyCard(): Promise<React.ReactNode> {
  const running = await loadRunning();
  if (running === null) return null;
  if (running.length === 0) {
    return (
      <AppLink href="/daily" className="dcard dcard-quiet">
        <span className="dcard-title">Daily</span>
        <span className="dcard-empty">Set up a challenge or a few rules for your days.</span>
      </AppLink>
    );
  }
  const shown = running.slice(0, MAX_LINES);
  const more = running.length - shown.length;
  return (
    <AppLink href="/daily" className="dcard">
      <span className="dcard-title">Daily</span>
      <ul className="dcard-lines">
        {shown.map((v) => (
          <li key={v.challenge.id} className="dcard-line" data-status={v.progress.status}>
            <span className="dcard-name">{v.challenge.name}</span>
            <span className="dcard-detail">{line(v)}</span>
          </li>
        ))}
      </ul>
      {more > 0 && <span className="dcard-more">+{more} more</span>}
      <span className="sr-only">{plural(running.length, "challenge")} running. Open Daily.</span>
    </AppLink>
  );
}
