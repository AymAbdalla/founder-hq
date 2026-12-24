import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { BadgeArt } from "@/components/badges";
import { requireSignedIn } from "@/components/signed-in";
import { loadAchievements } from "@/lib/achievements/data";
import type { AchievementState, FamilyState } from "@/lib/achievements/stats";
import { shortDateIn } from "@/lib/dates";

export const metadata = { title: "Achievements · Founder HQ" };

// Achievements: 112 badges in 14 families, each family a line of targets along one count (tasks
// done, days in a row, Daily ticks and so on). Nothing is stored: every badge is worked out from
// the account's own items, projects and Daily ticks each time the page is drawn. Earned and
// locked are always written in words; the picture and its color are extra.
export default async function AchievementsPage() {
  await connection();
  await requireSignedIn();
  const data = await loadAchievements();

  return (
    <AppFrame current="/achievements">
      <div className="page-head">
        <h1>Achievements</h1>
        {data && (
          <span className="when">
            {data.earned} of {data.total} earned
          </span>
        )}
      </div>
      {!data ? (
        <p role="alert" className="alert">Couldn&apos;t load your achievements. Try again in a moment.</p>
      ) : (
        <>
          <p className="lede ach-lede">
            Badges come from what you already do here: finishing tasks, keeping reminders, ticking your daily must-dos. Nothing extra to log.
          </p>
          {data.closest && (
            <p className="ach-closest">
              <span className="ach-closest-label">Closest</span> <strong>{data.closest.title}</strong>
              <span className="ach-closest-how"> · {data.closest.how}</span> <Count a={data.closest} />
            </p>
          )}
          {data.families.map((f) => (
            <FamilySection key={f.family.id} state={f} />
          ))}
        </>
      )}
    </AppFrame>
  );
}

function Count({ a }: { a: AchievementState }) {
  const shown = Math.min(a.value, a.target);
  return (
    <span className="ach-count">
      {shown} of {a.target}
    </span>
  );
}

function FamilySection({ state }: { state: FamilyState }) {
  const { family } = state;
  const heading = `ach-${family.id}`;
  return (
    <section className="ach-family" aria-labelledby={heading}>
      <h2 id={heading} className="ach-family-name">
        {family.name}
        <span className="ach-family-count">
          {state.earned} of {state.items.length} · {family.unit(state.value)}
        </span>
      </h2>
      <ul className="ach-grid">
        {state.items.map((a) => (
          <Badge key={a.id} a={a} tint={family.tint} next={state.next?.id === a.id} />
        ))}
      </ul>
    </section>
  );
}

function Badge({ a, tint, next }: { a: AchievementState; tint: string; next: boolean }) {
  return (
    <li className="badge" data-earned={a.earned ? "true" : "false"} data-next={next ? "" : undefined}>
      <BadgeArt id={a.id} tint={tint} />
      <span className="badge-title">{a.title}</span>
      <span className="badge-how">{a.how}</span>
      {a.earned ? (
        <span className="badge-state badge-earned">{a.earnedOn ? `Earned ${shortDateIn(`${a.earnedOn}T12:00:00Z`, "UTC")}` : "Earned"}</span>
      ) : next ? (
        <span className="badge-state">
          <progress className="badge-bar" max={a.target} value={Math.min(a.value, a.target)} aria-label={`${a.title} progress`} />
          <Count a={a} />
        </span>
      ) : (
        <span className="badge-state badge-locked">Locked</span>
      )}
    </li>
  );
}
