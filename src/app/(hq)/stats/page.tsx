import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { requireSignedIn } from "@/components/signed-in";
import { listItems } from "@/lib/items/data";
import { FLOW_LABEL } from "@/lib/items/links";
import { listProjects } from "@/lib/projects/data";
import { buildStats, parseStatDays, STAT_PERIODS, STUCK_DAYS, type Stats } from "@/lib/stats";
import { currentTimeZone, currentToday } from "@/lib/time-zone";

export const metadata = { title: "Stats · Founder HQ" };

const QUIET_SHOWN = 6;
const STUCK_SHOWN = 8;
const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);

// A bar drawn as SVG attributes (the content policy allows no inline styles). It is decoration:
// the number it shows is always written beside it.
function Bar({ value, max, warn = false }: { value: number; max: number; warn?: boolean }) {
  const width = max > 0 ? Math.round((value / max) * 10000) / 100 : 0;
  return (
    <svg className="stat-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect className="stat-track" x="0" y="0" width="100" height="6" />
      <rect className="stat-fill" data-value={value} data-warn={warn || undefined} x="0" y="0" width={width} height="6" />
    </svg>
  );
}

// Added and done for each of eight weeks: two bars a week, added as an outline and done solid,
// so they differ by shape as well as colour. The same numbers follow as a table.
function WeeksChart({ weeks }: { weeks: Stats["weeks"] }) {
  const max = Math.max(1, ...weeks.rows.flatMap((w) => [w.added, w.done]));
  const W = 40;
  const H = 96;
  const height = (n: number) => Math.round((n / max) * H * 100) / 100;
  return (
    <svg className="stat-weeks" viewBox={`0 0 ${W * weeks.rows.length} ${H + 22}`} role="img" aria-label={`Tasks added and done in each of the last 8 weeks. ${weeks.sentence}`}>
      <line className="stat-axis" x1="0" y1={H + 0.5} x2={W * weeks.rows.length} y2={H + 0.5} />
      {weeks.rows.map((w, i) => (
        <g key={w.start}>
          <rect className="stat-added" data-week={w.start} data-value={w.added} x={i * W + 7} y={H - height(w.added)} width="11" height={height(w.added)} />
          <rect className="stat-done" data-week={w.start} data-value={w.done} x={i * W + 21} y={H - height(w.done)} width="11" height={height(w.done)} />
          <text className="stat-week-label" x={i * W + W / 2} y={H + 15} textAnchor="middle">
            {w.label === "This week" ? "Now" : w.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

// Stats (spec P75): five things worked out from the account's own items, each with a sentence,
// a small chart with the same numbers in words, and a suggestion. `?days=7|30` picks the period
// for "Where the work went"; the other four describe the items as they are now.
export default async function StatsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const params = await searchParams;
  const period = parseStatDays(params.days);
  const [items, projects, today, zone] = await Promise.all([listItems(), listProjects(), currentToday(), currentTimeZone()]);
  const ok = items.ok && projects.ok;
  const stats = ok ? buildStats({ items: items.value, projects: projects.value, today, zone, days: period }) : null;

  return (
    <AppFrame current="/stats">
      <div className="page-head">
        <h1>Stats</h1>
        <nav className="stat-period" aria-label="Period">
          {STAT_PERIODS.map((d) => (
            <AppLink key={d} href={d === 30 ? "/stats" : `/stats?days=${d}`} aria-current={d === period ? "page" : undefined}>
              {d} days
            </AppLink>
          ))}
        </nav>
      </div>
      <p className="stats-lede">Five numbers, each with what it suggests doing. All of them come from tasks you already have.</p>
      {!stats && (
        <p role="alert" className="alert">
          Couldn&apos;t load your tasks. Try again in a moment.
        </p>
      )}
      {stats && (
        <div className="stats">
          <section className="stat" aria-labelledby="stat-done">
            <h2 id="stat-done">Where the work went · last {period} days</h2>
            <p className="stat-big">{stats.done.sentence}</p>
            {stats.done.rows.length > 0 && (
              <ul className="stat-rows">
                {stats.done.rows.map((row) => (
                  <li key={row.id ?? "none"} data-pc={row.color ?? undefined}>
                    <span className="stat-name">
                      <span className="pc-dot" data-pc={row.color ?? undefined} aria-hidden="true" />
                      {row.id ? <AppLink href={`/projects/${row.id}`}>{row.name}</AppLink> : row.name}
                    </span>
                    <Bar value={row.n} max={stats.done.rows[0].n} />
                    <span className="stat-num">{row.n} done</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="stat-do">Is that the project you meant to push?</p>
          </section>

          <section className="stat" aria-labelledby="stat-quiet">
            <h2 id="stat-quiet">Going quiet</h2>
            <p className="stat-big">{stats.quiet.sentence}</p>
            {stats.quiet.rows.length > 0 && (
              <ul className="stat-rows">
                {stats.quiet.rows.slice(0, QUIET_SHOWN).map((row) => (
                  <li key={row.id}>
                    <span className="stat-name">
                      <span className="pc-dot" data-pc={row.color ?? undefined} aria-hidden="true" />
                      <AppLink href={`/projects/${row.id}`}>{row.name}</AppLink>
                    </span>
                    <Bar value={row.days} max={stats.quiet.rows[0].days} />
                    <span className="stat-num">
                      {row.open} open · {row.never ? `nothing done yet, first task ${days(row.days)} ago` : row.days === 0 ? "last done today" : `last done ${days(row.days)} ago`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {stats.quiet.rows.length > QUIET_SHOWN && <p className="stat-more">And {stats.quiet.rows.length - QUIET_SHOWN} more.</p>}
            <p className="stat-do">Do one task there, or pause the project.</p>
          </section>

          <section className="stat" aria-labelledby="stat-blockers">
            <h2 id="stat-blockers">Biggest blockers</h2>
            <p className="stat-big">{stats.blockers.sentence}</p>
            {stats.blockers.rows.length > 0 && (
              <ul className="stat-rows">
                {stats.blockers.rows.map((row) => (
                  <li key={row.id}>
                    <span className="stat-name">
                      <AppLink href={`/items/${row.id}`}>{row.title}</AppLink>
                      <span className="stat-sub">
                        {row.project} · {FLOW_LABEL[row.status]}
                      </span>
                    </span>
                    <Bar value={row.frees} max={stats.blockers.rows[0].frees} />
                    <span className="stat-num">Frees {row.frees}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="stat-do">Do these first. Each one frees the most other work.</p>
          </section>

          <section className="stat" aria-labelledby="stat-stuck">
            <h2 id="stat-stuck">Stuck in Doing</h2>
            <p className="stat-big">{stats.stuck.sentence}</p>
            {stats.stuck.rows.length > 0 && (
              <ul className="stat-rows">
                {stats.stuck.rows.slice(0, STUCK_SHOWN).map((row) => (
                  <li key={row.id}>
                    <span className="stat-name">
                      <AppLink href={`/items/${row.id}`}>{row.title}</AppLink>
                      <span className="stat-sub">{row.project}</span>
                    </span>
                    <Bar value={row.days} max={Math.max(STUCK_DAYS, stats.stuck.rows[0].days)} warn={row.days >= STUCK_DAYS} />
                    <span className="stat-num" data-warn={row.days >= STUCK_DAYS || undefined}>
                      {row.days === 0 ? "Started today" : days(row.days)}
                      {row.days >= STUCK_DAYS ? " · stuck" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {stats.stuck.rows.length > STUCK_SHOWN && <p className="stat-more">And {stats.stuck.rows.length - STUCK_SHOWN} more in Doing.</p>}
            <p className="stat-do">Finish it, split it, or move it back to To do.</p>
          </section>

          <section className="stat stat-wide" aria-labelledby="stat-weeks">
            <h2 id="stat-weeks">Added and done, by week</h2>
            <p className="stat-big">{stats.weeks.sentence}</p>
            <WeeksChart weeks={stats.weeks} />
            <p className="stat-key">
              <span>
                <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
                  <rect className="stat-added" x="1" y="1" width="10" height="10" />
                </svg>
                Added (outline)
              </span>
              <span>
                <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
                  <rect className="stat-done" x="1" y="1" width="10" height="10" />
                </svg>
                Done (solid)
              </span>
            </p>
            <details className="stat-text">
              <summary>The same numbers as a table</summary>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Week starting</th>
                    <th scope="col">Added</th>
                    <th scope="col">Done</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.weeks.rows.map((w) => (
                    <tr key={w.start} data-week={w.start}>
                      <th scope="row">{w.label}</th>
                      <td>{w.added}</td>
                      <td>{w.done}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
            <p className="stat-do">If added stays above done, the list is growing faster than you clear it: add less or cut.</p>
          </section>
        </div>
      )}
    </AppFrame>
  );
}
