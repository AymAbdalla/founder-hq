import { connection } from "next/server";
import { AddItem } from "@/components/add-item";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { FirstProject } from "./first-project";
import { DoneGrid } from "@/components/done-grid";
import { AchievementsCard } from "@/components/achievements-card";
import { DailyCard } from "@/components/daily-card";
import { DoNext } from "@/components/do-next";
import { FocusCard } from "@/components/focus-card";
import { dayLabel, pickerProjects } from "@/components/items";
import { requireSignedIn } from "@/components/signed-in";
import { DoneToday, MasterCardLink, ProjectCardLink } from "@/components/today-cards";
import { ViewSwitch } from "@/components/view-switch";
import { todayIn } from "@/lib/dates";
import { listDone, listItems } from "@/lib/items/data";
import { doNext, masterCounts, projectCards } from "@/lib/items/today-cards";
import { listProjects } from "@/lib/projects/data";
import { currentTimeZone, hoursAgo } from "@/lib/time-zone";

// Today (plan slice 33; the Do next card comes from docs/plans/friendly-look.md): the one most
// urgent task first, then two master cards (high priority; medium and low), one card per project
// with something overdue, due today or undated, and a card for items with no project. Each
// card opens its own short page. There is no long list here. Done today sits folded under the
// cards, then the done-work grid for the last year (spec 3.4). A brand-new account sees the
// first-run screen instead (spec P3).
export default async function Home() {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();

  const zone = await currentTimeZone();
  const today = todayIn(zone);
  const since = hoursAgo(26);
  const [open, recent, projects, year] = await Promise.all([
    listItems({ open: true }),
    listItems({ doneSince: since }),
    pickerProjects(),
    listDone(hoursAgo(54 * 7 * 24)),
  ]);
  const doneToday = (recent.ok ? recent.value : []).filter((i) => i.done_at && todayIn(zone, new Date(i.done_at)) === today);

  if (open.ok && open.value.length === 0 && doneToday.length === 0 && projects.length === 0) {
    const anything = await listItems();
    if (anything.ok && anything.value.length === 0) return <FirstRun />;
  }

  const allOpen = open.ok ? open.value : [];
  const order = await listProjects();
  const { cards, noProject } = projectCards(allOpen, today, order.ok ? order.value.map((p) => p.id) : []);
  const master = masterCounts(allOpen, today);
  const next = doNext(allOpen, today);
  const nextWhy = next === null ? "" : next.why === "overdue" ? `overdue since ${dayLabel(next.item.due_date ?? today, today)}` : next.why === "today" ? "due today" : "no date";
  const date = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

  return (
    <AppFrame current="/">
      <div className="page-head">
        <h1>Today</h1>
        <span className="when">{date}</span>
        <ViewSwitch current="list" />
      </div>
      {/* Look D: on a computer the side comes second in the row but stays first in the page's
          order, so a keyboard and a phone meet Daily, Achievements and Stats first, as before. */}
      <div className="today">
        {/* First in the page's order, so a phone and a keyboard meet it first. */}
        {next && (
          <DoNext
            id={next.item.id}
            title={next.item.title}
            why={nextWhy}
            priority={next.item.priority}
            project={next.item.project ? { id: next.item.project.id, name: next.item.project.name, color: next.item.project.color } : null}
          />
        )}
        <div className="today-side">
          <div className="today-cards">
            <DailyCard />
            <AchievementsCard />
            <FocusCard zone={zone} today={today} />
          </div>
          <p className="today-more">
            <AppLink href="/stats">Stats</AppLink>
            <span>Where the work went, what is stuck and what to do first.</span>
          </p>
        </div>
        <div className="today-main">
      <AddItem projects={projects} />
      {!open.ok && (
        <p role="alert" className="alert">
          Couldn&apos;t load your items. Try again in a moment.
        </p>
      )}
      <section className="tc-masters" aria-label="By priority">
        <MasterCardLink target={{ kind: "high" }} label="High priority" counts={master.high} />
        <MasterCardLink target={{ kind: "rest" }} label="Medium and low" counts={master.rest} />
      </section>
      {open.ok && cards.length === 0 && !noProject && <p className="tc-empty">Nothing overdue, nothing due today and nothing undated.</p>}
      {(cards.length > 0 || noProject) && (
        <section className="tc-grid" aria-label="Projects">
          {cards.map((card) => (
            <ProjectCardLink key={card.id} card={card} />
          ))}
          {noProject && <ProjectCardLink card={noProject} />}
        </section>
      )}
      <DoneToday items={doneToday} today={today} />
        </div>
      </div>
      <DoneGrid doneAts={year.ok ? year.value.map((d) => d.done_at) : []} timeZone={zone} today={today} weeks={53} span="the last year" />
    </AppFrame>
  );
}

function FirstRun() {
  return (
    <AppFrame current="/">
      <div className="page-head">
        <h1>Welcome to Founder HQ</h1>
      </div>
      <p className="lede">You have no projects or items yet.</p>
      <h2 id="next-steps">Next steps</h2>
      <ol className="steps" aria-labelledby="next-steps">
        <li>Name a project: something you are building.</li>
        <li>Connect GitHub (optional), so an item ticks itself when its pull request merges.</li>
        <li>Connect an agent (optional), so an AI tool such as Claude can read and add to your tasks.</li>
      </ol>
      <FirstProject />
    </AppFrame>
  );
}
