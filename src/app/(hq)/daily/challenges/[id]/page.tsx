import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { ChallengeBody } from "@/components/daily-parts";
import { DailyInlineForm, MustDoFields } from "@/components/daily-forms";
import { requireSignedIn } from "@/components/signed-in";
import { getChallengeView } from "@/lib/daily/data";
import { attemptText, shortDate } from "@/lib/daily/format";
import { AREA_LABEL, PAUSE_REASONS, isDailyId, linkHost } from "@/lib/daily/input";
import { addDays } from "@/lib/dates";
import { addMustDoAction, endChallengeAction, pauseAction, removeMustDoAction, restartChallengeAction, updateMustDoAction } from "../../actions";

export const metadata = { title: "Challenge · Founder HQ" };

const PROBLEMS: Record<string, string> = {
  remove: "Couldn't remove that must-do. Try again.",
  "remove-last": "A challenge needs at least one must-do. Add another first, or end the challenge.",
  "pause-early": "This challenge hasn't started yet, so there is nothing to pause.",
  pause: "Couldn't pause. It may already be paused, or yesterday is before this challenge began.",
  "pause-reason": "Choose a reason for the pause.",
  resume: "Couldn't resume. Try again.",
  end: "Couldn't end the challenge. Try again.",
  restart: "Couldn't start it again. Try again.",
};
const REASON_LABEL: Record<string, string> = { illness: "Illness", injury: "Injury", other: "Other" };

function NotFound({ failed }: { failed: boolean }) {
  return (
    <AppFrame current="/daily">
      <div className="page-head">
        <h1>{failed ? "Couldn't load the challenge" : "Challenge not found"}</h1>
      </div>
      <p className="lede">
        {failed ? "Try again in a moment." : "It may have been deleted, or the address is wrong."} <AppLink href="/daily">Back to Daily</AppLink>
      </p>
    </AppFrame>
  );
}

export default async function ChallengePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ problem?: string }> }) {
  await connection();
  await requireSignedIn();
  const { id } = await params;
  const { problem } = await searchParams;
  if (!isDailyId(id)) return <NotFound failed={false} />;
  const loaded = await getChallengeView(id);
  if (!loaded.ok) return <NotFound failed />;
  const view = loaded.value;
  if (!view) return <NotFound failed={false} />;

  const { challenge, progress, today } = view;
  const message = problem && Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : null;
  const live = progress.status === "active" || progress.status === "paused" || progress.status === "upcoming";
  const inForce = view.mustDos.filter((m) => m.removed_on === null || m.removed_on > today);
  const canPauseYesterday = addDays(today, -1) >= challenge.tracked_from;

  return (
    <AppFrame current="/daily">
      <nav className="crumbs" aria-label="Breadcrumb">
        <AppLink href="/daily">Daily</AppLink> / <span>Challenge</span>
      </nav>
      <div className="page-head item-head">
        <h1>{challenge.name}</h1>
      </div>
      <p className="facts">
        <span>
          {challenge.length_days} days from {shortDate(challenge.start_date)}
        </span>
        <span>
          Days turn over at midnight, {challenge.time_zone} time
        </span>
      </p>
      {message && (
        <p role="alert" className="alert">
          {message}
        </p>
      )}
      <section className="dch dch-page" aria-label="Today">
        <ChallengeBody view={view} where="page" />
      </section>

      {live && (
        <section aria-labelledby="mustdos-h" className="dsection">
          <h2 id="mustdos-h">Manage must-dos</h2>
          {inForce.length === 0 && <p className="empty-row">No must-dos yet.</p>}
          <ul className="dmanage">
            {inForce.map((m) => {
              const host = linkHost(m.link);
              return (
                <li key={m.id} className="dmanage-row">
                  <div className="dmanage-main">
                    <span className="dmanage-title">{m.title}</span>
                    <span className="muted small">
                      {m.area ? AREA_LABEL[m.area] : "No area"}
                      {host ? ` · ${host}` : ""}
                      {m.removed_on ? ` · ends ${shortDate(m.removed_on)}` : ""}
                    </span>
                  </div>
                  <details className="drule-edit">
                    <summary>
                      Edit<span className="sr-only"> must-do: {m.title}</span>
                    </summary>
                    <DailyInlineForm action={updateMustDoAction.bind(null, m.id)} submitLabel="Save must-do" savedText="Saved.">
                      <MustDoFields prefix={`md-${m.id}`} title={m.title} area={m.area ?? ""} link={m.link ?? ""} />
                    </DailyInlineForm>
                  </details>
                  <form action={removeMustDoAction.bind(null, challenge.id, m.id)}>
                    <button type="submit" className="btn btn-small btn-quiet-danger">
                      Remove<span className="sr-only"> must-do: {m.title}</span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
          <p className="muted small">Removing a must-do keeps past days judged by what was required then, so your history doesn&apos;t change.</p>
          <h3 className="dsub">Add a must-do</h3>
          <DailyInlineForm action={addMustDoAction.bind(null, challenge.id)} submitLabel="Add must-do" savedText="Must-do added." clearOnSaved className="dform dform-inline">
            <MustDoFields prefix="new-md" />
          </DailyInlineForm>
        </section>
      )}

      {progress.status === "active" && (
        <section aria-labelledby="pause-h" className="dsection">
          <h2 id="pause-h">Pause</h2>
          <p className="muted small">For real illness or injury. Paused days don&apos;t count and don&apos;t reset.</p>
          <form action={pauseAction.bind(null, challenge.id)} className="dform dform-inline">
            <div className="dform-fields">
              <div className="field">
                <label htmlFor="pause-from">Pause from</label>
                <select id="pause-from" name="from" defaultValue="today">
                  <option value="today">Today</option>
                  {canPauseYesterday && <option value="yesterday">Yesterday</option>}
                </select>
              </div>
              <div className="field">
                <label htmlFor="pause-reason">Reason</label>
                <select id="pause-reason" name="reason" defaultValue="illness">
                  {PAUSE_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {REASON_LABEL[r]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="dform-actions">
              <button type="submit" className="btn btn-small">
                Pause challenge
              </button>
            </div>
          </form>
        </section>
      )}

      <section aria-labelledby="attempts-h" className="dsection">
        <h2 id="attempts-h">Past attempts</h2>
        {progress.attempts.length === 0 ? (
          <p className="empty-row">None yet. Every time a day is missed, the attempt is listed here.</p>
        ) : (
          <table className="ptable dattempts">
            <caption className="sr-only">Past attempts</caption>
            <thead>
              <tr>
                <th scope="col">Attempt</th>
              </tr>
            </thead>
            <tbody>
              {[...progress.attempts].reverse().map((a) => (
                <tr key={`${a.startDay}-${a.endDay}`}>
                  <td>{attemptText(a, challenge.length_days)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section aria-labelledby="more-h" className="dsection">
        <h2 id="more-h">More</h2>
        <div className="actions">
          {!live && (
            <form action={restartChallengeAction.bind(null, challenge.id)}>
              <button type="submit" className="btn">
                Start again
              </button>
            </form>
          )}
          <AppLink href={`/daily/challenges/${challenge.id}/delete`} className="btn btn-quiet-danger">
            Delete challenge
          </AppLink>
        </div>
        {live && (
          <details className="dend">
            <summary>End challenge</summary>
            <p className="muted small">Ending stops the count and keeps this attempt in the list. It can&apos;t be undone, but Start again makes a fresh copy.</p>
            <form action={endChallengeAction.bind(null, challenge.id)}>
              <button type="submit" className="btn btn-small btn-danger">
                End challenge
              </button>
            </form>
          </details>
        )}
      </section>
    </AppFrame>
  );
}
