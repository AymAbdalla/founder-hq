import { RulesShell } from "./daily-rules-shell";
import { AppLink } from "@/components/app-link";
import { addDays } from "@/lib/dates";
import { resumeAction, deleteRuleAction, updateRuleAction } from "@/app/(hq)/daily/actions";
import type { ChallengeView, Rule } from "@/lib/daily/data";
import { missingText, shortDate, todayText, dayText, plural } from "@/lib/daily/format";
import { AREAS, AREA_LABEL } from "@/lib/daily/input";
import { isRequired } from "@/lib/daily/progress";
import { DailyInlineForm, RuleFields } from "./daily-forms";
import { DailyMustDo } from "./daily-must-do";

function Checklist({ view, day, label }: { view: ChallengeView; day: string; label: string }) {
  const ticked = new Set(view.ticks.filter((t) => t.day === day).map((t) => t.must_do_id));
  const required = view.mustDos.filter((m) => isRequired(m, day));
  return (
    <ul className="dmd-list" aria-label={label}>
      {required.map((m) => (
        <DailyMustDo key={`${m.id}-${day}`} id={m.id} title={m.title} area={m.area} link={m.link} day={day} done={ticked.has(m.id)} />
      ))}
    </ul>
  );
}

// What a challenge looks like on /daily and on its own page: the day number, a thin progress
// line, today's checklist and, when yesterday is missing something, the way to fix it.
// `where` says which page a Resume button comes back to.
export function ChallengeBody({ view, where }: { view: ChallengeView; where: "list" | "page" }) {
  const { challenge, progress, today } = view;
  const yesterday = progress.yesterday;
  const running = progress.status === "active";
  const fixCount = yesterday && running ? yesterday.missing.length : 0;
  const filled = Math.min(challenge.length_days, progress.daysDone + (running && progress.today.total > 0 && progress.today.done === progress.today.total ? 1 : 0));
  return (
    <div className="dch-body">
      <p className="dch-status">
        <strong className="dch-day">{dayText(progress, challenge.length_days, challenge.start_date)}</strong>
        {running && <span className="dch-count"> · {todayText(progress)}</span>}
        {progress.status === "completed" && <span className="dch-count"> · all {challenge.length_days} days, finished {shortDate(progress.completedOn ?? challenge.start_date)}</span>}
        {progress.status === "ended" && <span className="dch-count"> · ended {shortDate(challenge.ended_on ?? challenge.start_date)}</span>}
      </p>
      {(running || progress.status === "paused" || progress.status === "completed") && (
        <progress className="dch-bar" max={challenge.length_days} value={progress.status === "completed" ? challenge.length_days : filled} aria-label={`${filled} of ${challenge.length_days} days finished`} />
      )}
      {running && (
        <>
          {progress.today.total === 0 ? <p className="muted">No must-dos yet. Add some on the challenge page.</p> : <Checklist view={view} day={today} label={`Today's must-dos for ${challenge.name}`} />}
          {fixCount > 0 && yesterday && (
            <div className="dch-fix">
              <p className="dch-note">{missingText(fixCount)}</p>
              <details>
                <summary>Fix yesterday ({shortDate(yesterday.day)})</summary>
                <Checklist view={view} day={yesterday.day} label={`Yesterday's must-dos for ${challenge.name}`} />
              </details>
            </div>
          )}
        </>
      )}
      {progress.status === "paused" && (
        <div className="dch-pause">
          <p className="dch-note">
            Paused since {shortDate(progress.pausedSince ?? today)}. Paused days don&apos;t count and don&apos;t reset. Day {progress.daysDone + 1} is next.
          </p>
          <form action={resumeAction.bind(null, challenge.id, where)}>
            <button type="submit" className="btn btn-small">
              Resume
            </button>
          </form>
        </div>
      )}
      {progress.status === "upcoming" && <p className="muted">Starts {shortDate(challenge.start_date)}. Nothing to tick yet.</p>}
    </div>
  );
}

// A finished or ended challenge as one quiet line.
export function FinishedRow({ view }: { view: ChallengeView }) {
  const { challenge, progress } = view;
  return (
    <li className="dfin">
      <AppLink href={`/daily/challenges/${challenge.id}`}>{challenge.name}</AppLink>
      <span className="muted">
        {progress.status === "completed" ? `Completed · ${plural(challenge.length_days, "day")}` : `Ended · reached ${plural(progress.daysDone, "day")}`}
      </span>
    </li>
  );
}

export function RulesSection({ rules }: { rules: Rule[] }) {
  return (
    <RulesShell hasRules={rules.length > 0}>
      <p className="muted drules-lede">Standing rules you live by. They aren&apos;t ticked off each day.</p>
      {rules.length === 0 && <p className="empty-row">No rules yet. A rule is a line like “Ship something small every week”.</p>}
      {AREAS.map((area) => {
        const own = rules.filter((r) => r.area === area);
        if (own.length === 0) return null;
        return (
          <section key={area} aria-labelledby={`rules-${area}`} className="drules-group">
            <h3 id={`rules-${area}`}>{AREA_LABEL[area]}</h3>
            <ul className="drules-list">
              {own.map((r) => (
                <li key={r.id} className="drule">
                  <span className="drule-body">{r.body}</span>
                  <details className="drule-edit">
                    <summary>
                      Edit<span className="sr-only"> rule: {r.body}</span>
                    </summary>
                    <DailyInlineForm action={updateRuleAction.bind(null, r.id)} submitLabel="Save rule" savedText="Saved.">
                      <RuleFields prefix={`rule-${r.id}`} area={r.area} body={r.body} />
                    </DailyInlineForm>
                  </details>
                  <form action={deleteRuleAction.bind(null, r.id)}>
                    <button type="submit" className="btn btn-small btn-quiet-danger">
                      Delete<span className="sr-only"> rule: {r.body}</span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </RulesShell>
  );
}

export function yesterdayOf(view: ChallengeView): string {
  return addDays(view.today, -1);
}
