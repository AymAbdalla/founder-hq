import { AppLink } from "@/components/app-link";
import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { Icon } from "@/components/icons";
import { STATUS_LABEL } from "@/components/projects";
import { ProjectListCard } from "@/components/today-cards";
import { requireSignedIn } from "@/components/signed-in";
import { projectSummary, type ProjectSummary } from "@/lib/activity";
import { todayIn } from "@/lib/dates";
import { listItems, type Item } from "@/lib/items/data";
import { openCounts } from "@/lib/items/today-cards";
import { listProjects } from "@/lib/projects/data";
import { currentTimeZone } from "@/lib/time-zone";
import { PROJECT_STATUSES, isProjectStatus, type ProjectStatus } from "@/lib/projects/input";

export const metadata = { title: "Projects · Founder HQ" };

// Spec P16: tabs for active, paused and archived, and a search box. Each project is a card, the
// same card as Today's (plan slice 33): its open tasks in words and its next step. The card opens
// the project's own page. "Show details" (a plain link, ?details=1) adds the last item ticked done
// and the last 7 days under every card; they are hidden by default to keep the cards short.
// Plan progress and the last commit appear only for projects with a linked repo (slices 11, 12).
export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; details?: string }> }) {
  await connection();
  await requireSignedIn();
  const params = await searchParams;
  const status: ProjectStatus = isProjectStatus(params.status) ? params.status : "active";
  const query = (params.q ?? "").trim().slice(0, 100);
  const details = params.details === "1";
  const listHref = (s: ProjectStatus, d: boolean, q: string) => {
    const search = new URLSearchParams();
    if (s !== "active") search.set("status", s);
    if (q) search.set("q", q);
    if (d) search.set("details", "1");
    const text = search.toString();
    return text ? `/projects?${text}` : "/projects";
  };

  const zone = await currentTimeZone();
  const today = todayIn(zone);
  const [all, items] = await Promise.all([listProjects(), listItems()]);
  const projects = all.ok ? all.value : [];
  const byProject = new Map<string, Item[]>();
  for (const item of items.ok ? items.value : []) {
    if (item.project_id) byProject.set(item.project_id, [...(byProject.get(item.project_id) ?? []), item]);
  }
  const summaries = new Map<string, ProjectSummary>(projects.map((p) => [p.id, projectSummary(byProject.get(p.id) ?? [], today, zone)]));
  const count = (s: ProjectStatus) => projects.filter((p) => p.status === s).length;
  const needle = query.toLowerCase();
  const shown = projects.filter(
    (p) => p.status === status && (!needle || [p.name, p.summary, p.kind].some((t) => t?.toLowerCase().includes(needle))),
  );

  return (
    <AppFrame current="/projects">
      <div className="page-head">
        <h1>Projects</h1>
        <AppLink href="/projects/new" className="btn btn-primary btn-small head-action">
          <Icon name="plus" />
          New project
        </AppLink>
      </div>

      {!all.ok ? (
        <p role="alert" className="alert">Couldn&apos;t load your projects. Try again in a moment.</p>
      ) : projects.length === 0 ? (
        <div className="empty-state">
          <p>No projects yet.</p>
          <p className="muted">A project is anything with steps: an app, a side project or a business. Add one, then jot its to-dos into it.</p>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <nav className="tabs" aria-label="Status">
              {PROJECT_STATUSES.map((s) => (
                <AppLink key={s} href={listHref(s, details, "")} aria-current={s === status ? "page" : undefined}>
                  {STATUS_LABEL[s]} <span className="n">{count(s)}</span>
                </AppLink>
              ))}
            </nav>
            <form className="search" method="get" action="/projects" role="search">
              <Icon name="all" />
              {status !== "active" && <input type="hidden" name="status" value={status} />}
              {details && <input type="hidden" name="details" value="1" />}
              <input type="search" name="q" defaultValue={query} placeholder="Find a project" aria-label="Find a project" maxLength={100} />
            </form>
          </div>

          {shown.length === 0 ? (
            <p className="empty-row">
              {query ? `No ${status} project matches “${query}”.` : `No ${status} projects.`}
            </p>
          ) : (
            <>
              <p className="tc-toggle">
                <AppLink href={listHref(status, !details, query)} className="btn btn-small">
                  {details ? "Hide details" : "Show details"}
                </AppLink>
              </p>
              <section className="tc-grid" aria-label="Projects">
                {shown.map((p) => {
                  const summary = summaries.get(p.id)!;
                  return (
                    <ProjectListCard
                      key={p.id}
                      project={p}
                      counts={openCounts(byProject.get(p.id) ?? [], today)}
                      done={(byProject.get(p.id) ?? []).filter((i) => i.done_at !== null).length}
                      next={summary.next?.title ?? null}
                      detail={details ? { latest: summary.latest, week: summary.week, zone } : undefined}
                    />
                  );
                })}
              </section>
            </>
          )}
        </>
      )}
    </AppFrame>
  );
}
