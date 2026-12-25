import { AppLink } from "@/components/app-link";
import { AppFrame } from "@/components/app-frame";
import { WeekStrip } from "@/components/done-grid";
import { ItemGroup, ItemRow } from "@/components/items";
import { STATUS_LABEL, shortDate } from "@/components/projects";
import { cardHref, openCountsLabel, type CardPageGroups, type CardTarget, type Counts, type OpenCounts, type ProjectCard } from "@/lib/items/today-cards";
import type { ProjectColor } from "@/lib/projects/colors";
import type { ProjectStatus } from "@/lib/projects/input";
import type { Item } from "@/lib/items/data";
import type { ProjectSummary } from "@/lib/activity";
import type { CardFocus } from "@/lib/items/today-focus";

// "1 overdue · 2 today · 4 no date", zero counts left out. Overdue is red and also a word.
function CountWords({ counts }: { counts: Counts }) {
  return (
    <span className="tc-counts">
      {counts.overdue > 0 && <span className="tc-late">{counts.overdue} overdue</span>}
      {counts.today > 0 && <span>{counts.today} today</span>}
      {counts.undated > 0 && <span>{counts.undated} no date</span>}
    </span>
  );
}

function countsLabel(counts: Counts): string {
  return [
    counts.overdue > 0 ? `${counts.overdue} overdue` : "",
    counts.today > 0 ? `${counts.today} due today` : "",
    counts.undated > 0 ? `${counts.undated} with no date` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

// The one project card, used by Today and by the Projects list so the two always match. One
// link; `label` is its accessible name. `status` says "Paused" or "Archived" in words.
export function CardLink({
  href,
  name,
  color,
  label,
  status,
  counts,
  last,
  about,
  progress,
}: {
  href: string;
  name: string;
  color: ProjectColor | null;
  label: string;
  status?: string;
  counts: React.ReactNode;
  last?: string;
  // The Projects list adds the project's one-line description and how far along it is.
  about?: string;
  progress?: { done: number; total: number };
}) {
  return (
    <AppLink href={href} className="tc-card" data-pc={color ?? undefined} aria-label={label}>
      <span className="tc-name">
        {name}
        {status && <span className="tc-status">{status}</span>}
      </span>
      {about && <span className="tc-about">{about}</span>}
      {progress && progress.total > 0 && (
        <span className="tc-progress">
          <span>
            {progress.done} of {progress.total} done
          </span>
          <progress max={progress.total} value={progress.done} aria-hidden="true" />
        </span>
      )}
      {counts}
      {last && progress && <span className="tc-next">Next</span>}
      {last && <span className="tc-top">{last}</span>}
    </AppLink>
  );
}

// A card on Today: counts of what is overdue, due today or undated, and the most urgent task.
export function ProjectCardLink({ card }: { card: ProjectCard<Item> }) {
  const target: CardTarget = card.id === null ? { kind: "none" } : { kind: "project", id: card.id };
  return (
    <CardLink
      href={cardHref(target)}
      name={card.name}
      color={card.color}
      label={`${card.name}: ${countsLabel(card.counts)}`}
      counts={<CountWords counts={card.counts} />}
      last={card.top.title}
    />
  );
}

// A card on the Projects list: every open task counted, the next step, and the project's page.
// With `detail`, the last item ticked done and the last 7 days sit under the card, outside its
// link, so the card stays one tap target and the details are read out on their own. The date is
// the day in the person's own time zone, the same calendar the 7-day strip uses.
export function ProjectListCard({
  project,
  counts,
  done,
  next,
  detail,
}: {
  project: { id: string; name: string; color: ProjectColor | null; status: ProjectStatus; summary?: string | null };
  counts: OpenCounts;
  done: number;
  next: string | null;
  detail?: Pick<ProjectSummary, "latest" | "week"> & { zone: string };
}) {
  const status = project.status === "active" ? undefined : STATUS_LABEL[project.status];
  const label = `${project.name}${status ? ` (${status.toLowerCase()})` : ""}: ${openCountsLabel(counts)}`;
  const card = (
    <CardLink
      href={`/projects/${project.id}`}
      name={project.name}
      color={project.color}
      label={label}
      status={status}
      counts={
        <span className="tc-counts">
          {counts.open === 0 ? (
            <span>No open tasks</span>
          ) : (
            <>
              <span>{counts.open} open</span>
              {counts.overdue > 0 && <span className="tc-late">{counts.overdue} overdue</span>}
              {counts.today > 0 && <span>{counts.today} today</span>}
              {counts.undated > 0 && <span>{counts.undated} no date</span>}
            </>
          )}
        </span>
      }
      last={next ?? undefined}
      about={project.summary ?? undefined}
      progress={{ done, total: done + counts.open }}
    />
  );
  if (!detail) return card;
  return (
    <div className="tc-wrap" role="group" aria-label={`${project.name} details`}>
      {card}
      <div className="tc-extra">
        <span className="tc-latest">
          {detail.latest ? (
            <>
              <span>Latest done:</span>{" "}
              <span className="tc-latest-title" title={detail.latest.title}>
                {detail.latest.title}
              </span>
            </>
          ) : (
            "Nothing done yet"
          )}
        </span>
        {detail.latest && <span className="tc-latest-date">{shortDate(detail.latest.done_at, detail.zone)}</span>}
        <WeekStrip week={detail.week} />
      </div>
    </div>
  );
}

export function MasterCardLink({ target, label, counts }: { target: CardTarget; label: string; counts: { now: number; more: number } }) {
  const nothing = counts.now === 0 && counts.more === 0;
  const now = nothing ? "Nothing at this priority." : counts.now === 0 ? "Nothing needs you now" : `${counts.now === 1 ? "needs" : "need"} you now`;
  const more = counts.more > 0 ? `${counts.more} more upcoming or undated` : "";
  const name = `${label}: ${nothing ? "nothing at this priority" : counts.now === 0 ? "nothing needs you now" : `${counts.now} ${now}`}${more ? `, ${more}` : ""}`;
  return (
    <AppLink href={cardHref(target)} className="tc-master" data-empty={nothing ? "" : undefined} data-now={counts.now > 0 ? "" : undefined} aria-label={name}>
      <span className="tc-name">{label}</span>
      <span className="tc-big" aria-hidden="true">{counts.now}</span>
      <span className="tc-sub" aria-hidden="true">{now}</span>
      <span className="tc-more" aria-hidden="true">{more}</span>
    </AppLink>
  );
}

// A group that starts closed: its summary has the title and the count.
function FoldedGroup({ title, items, today, hideProject, extra }: { title: string; items: Item[]; today: string; hideProject?: boolean; extra?: (item: Item) => React.ReactNode }) {
  if (items.length === 0) return null;
  return (
    <details className="tc-fold">
      <summary>
        {title} <span className="n">{items.length}</span>
      </summary>
      <ul className="rows">
        {items.map((item) => (
          <ItemRow key={item.id} item={item} today={today} hideProject={hideProject} extra={extra?.(item)} />
        ))}
      </ul>
    </details>
  );
}

// A project card's page (spec P14): where to start and why, what else is due today, then two
// closed groups: what holds other tasks up, and every open task.
export function CardFocusGroups({ focus, today }: { focus: CardFocus<Item>; today: string }) {
  const hideProject = true;
  const why = new Map(focus.start.map((s) => [s.item.id, s.reasons]));
  const freeing = new Map(focus.holding.map((h) => [h.item.id, h.frees]));
  return (
    <>
      <ItemGroup
        title="Start here"
        items={focus.start.map((s) => s.item)}
        today={today}
        hideProject={hideProject}
        empty={focus.all.length === 0 ? "Nothing open here." : "Nothing stands out right now. Everything open is under All open tasks."}
        extra={(item) => <span className="tc-why">{(why.get(item.id) ?? []).join(" · ")}</span>}
      />
      <ItemGroup title="Also today" items={focus.also} today={today} hideProject={hideProject} />
      <FoldedGroup
        title="Holding others up"
        items={focus.holding.map((h) => h.item)}
        today={today}
        hideProject={hideProject}
        extra={(item) => {
          const n = freeing.get(item.id) ?? 0;
          return <span className="tc-why">{`Frees ${n} ${n === 1 ? "task" : "tasks"}`}</span>;
        }}
      />
      <FoldedGroup title="All open tasks" items={focus.all} today={today} hideProject={hideProject} />
    </>
  );
}

export function DoneToday({ items, today }: { items: Item[]; today: string }) {
  if (items.length === 0) return null;
  return (
    <details className="tc-fold tc-done">
      <summary>
        Done today <span className="n">{items.length}</span>
      </summary>
      <ul className="rows">
        {items.map((item) => (
          <ItemRow key={item.id} item={item} today={today} />
        ))}
      </ul>
    </details>
  );
}

// The groups on a card's page: Overdue, Today, then (master cards) Upcoming and No date folded.
export function CardGroups({ groups, today, target }: { groups: CardPageGroups<Item>; today: string; target: CardTarget }) {
  const master = target.kind === "high" || target.kind === "rest";
  const hideProject = target.kind === "project";
  return (
    <>
      <ItemGroup title="Overdue" items={groups.overdue} today={today} tone="overdue" hideProject={hideProject} />
      <ItemGroup title="Today" items={groups.today} today={today} empty="Nothing left for today." hideProject={hideProject} />
      {master && <FoldedGroup title="Upcoming" items={groups.upcoming} today={today} />}
      <FoldedGroup title="No date" items={groups.undated} today={today} hideProject={hideProject} />
    </>
  );
}

export function CardCrumbs({ name }: { name: string }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <AppLink href="/">Today</AppLink> / <span>{name}</span>
    </nav>
  );
}

// Bad card names, and ids that are not this account's, both land here, so they look the same.
export function CardNotFound({ failed }: { failed: boolean }) {
  return (
    <AppFrame current="/">
      <div className="page-head">
        <h1>{failed ? "Couldn't load the card" : "Card not found"}</h1>
      </div>
      <p className="lede">
        {failed ? "Try again in a moment." : "It may have been deleted, or the address is wrong."} <AppLink href="/">Back to Today</AppLink>
      </p>
    </AppFrame>
  );
}
