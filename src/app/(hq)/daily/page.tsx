import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { ChallengeBody, FinishedRow, RulesSection } from "@/components/daily-parts";
import { DailyInlineForm, RuleFields } from "@/components/daily-forms";
import { Icon } from "@/components/icons";
import { requireSignedIn } from "@/components/signed-in";
import { listRules, loadChallenges } from "@/lib/daily/data";
import { addRuleAction } from "./actions";

export const metadata = { title: "Daily · Founder HQ" };

const PROBLEMS: Record<string, string> = {
  resume: "Couldn't resume that challenge. Try again.",
  rule: "Couldn't delete that rule. Try again.",
};

// Plan slice 35: challenges with daily must-dos, and standing rules by area.
export default async function DailyPage({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  await connection();
  await requireSignedIn();
  const { problem } = await searchParams;
  const [challenges, rules] = await Promise.all([loadChallenges(), listRules()]);
  const message = problem && Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : null;

  if (!challenges.ok || !rules.ok) {
    return (
      <AppFrame current="/daily">
        <div className="page-head">
          <h1>Daily</h1>
        </div>
        <p className="lede">Couldn&apos;t load Daily. Try again in a moment.</p>
      </AppFrame>
    );
  }

  const running = challenges.value.filter((v) => ["active", "paused", "upcoming"].includes(v.progress.status));
  const finished = challenges.value.filter((v) => v.progress.status === "completed" || v.progress.status === "ended");
  const empty = challenges.value.length === 0;

  return (
    <AppFrame current="/daily">
      <div className="page-head">
        <h1>Daily</h1>
        <AppLink href="/daily/challenges/new" className="btn btn-small head-action daily-new">
          <Icon name="plus" />
          New challenge
        </AppLink>
      </div>
      {message && (
        <p role="alert" className="alert">
          {message}
        </p>
      )}

      <section aria-labelledby="challenges-h" className="dsection">
        <h2 id="challenges-h">Challenges</h2>
        {empty ? (
          <div className="empty-state">
            <p>
              A <strong>challenge</strong> is a run of days with a few must-dos you tick off each day, like “30 days: walk, read, plan tomorrow”. Miss one and the next morning is day 1 again.
            </p>
            <p>
              A <strong>rule</strong> is a standing line you live by, like “Ship something small every week”. Rules aren&apos;t ticked off.
            </p>
            <p>
              <AppLink href="/daily/challenges/new" className="btn btn-primary">
                New challenge
              </AppLink>
            </p>
          </div>
        ) : (
          running.map((view) => (
            <article key={view.challenge.id} className="dch" aria-labelledby={`ch-${view.challenge.id}`}>
              <h3 id={`ch-${view.challenge.id}`} className="dch-name">
                <AppLink href={`/daily/challenges/${view.challenge.id}`}>{view.challenge.name}</AppLink>
              </h3>
              <ChallengeBody view={view} where="list" />
            </article>
          ))
        )}
        {!empty && running.length === 0 && <p className="empty-row">Nothing running right now.</p>}
        {finished.length > 0 && (
          <details className="dfinished">
            <summary>Finished and ended ({finished.length})</summary>
            <ul className="dfin-list">
              {finished.map((view) => (
                <FinishedRow key={view.challenge.id} view={view} />
              ))}
            </ul>
          </details>
        )}
      </section>

      <RulesSection rules={rules.value} />
      <section aria-labelledby="rule-add-h" className="drule-add">
        <h3 id="rule-add-h">Add a rule</h3>
        <DailyInlineForm action={addRuleAction} submitLabel="Add rule" savedText="Rule added." clearOnSaved className="dform dform-inline">
          <RuleFields prefix="new-rule" />
        </DailyInlineForm>
      </section>
    </AppFrame>
  );
}
