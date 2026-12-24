import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { BoardView, type BoardCard } from "@/components/board-view";
import { dueText } from "@/components/items";
import { requireSignedIn } from "@/components/signed-in";
import { ViewSwitch } from "@/components/view-switch";
import { DONE_SHORT_DAYS, DONE_WINDOW_DAYS, INBOX_FILTER, boardItems, parseBoardPriority, parseBoardProject, parseBoardSearch } from "@/lib/items/board";
import { listItems, type Item } from "@/lib/items/data";
import { KIND_LABEL, PRIORITIES, PRIORITY_LABEL, itemRef } from "@/lib/items/input";
import { currentSort } from "@/lib/items/sort";
import { listProjects } from "@/lib/projects/data";
import { currentToday, hoursAgo } from "@/lib/time-zone";

export const metadata = { title: "Board · Founder HQ" };

// Spec P55: every item of the account in four columns (Waiting, Ready, Doing, Done). Items of
// archived projects stay out. The filters live in the address (?project=, ?priority=, ?q=) as a
// plain form, so they work without JavaScript and the counts and the bar follow them.
export default async function BoardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const query = await searchParams;
  const project = parseBoardProject(query.project);
  const priority = parseBoardPriority(query.priority);
  const q = parseBoardSearch(query.q);
  const filtered = Boolean(project || priority || q);
  const [open, recent, projects, today, sort] = await Promise.all([
    listItems({ open: true }),
    listItems({ doneSince: hoursAgo(DONE_WINDOW_DAYS * 24) }),
    listProjects("active"),
    currentToday(),
    currentSort(),
  ]);
  const failed = !open.ok || !recent.ok;
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const item of [...(open.ok ? open.value : []), ...(recent.ok ? recent.value : [])]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      items.push(item);
    }
  }
  const now = new Date();
  const recentFrom = now.getTime() - DONE_SHORT_DAYS * 86_400_000;
  const toCard = (item: Item): BoardCard => {
    const done = item.state === "done";
    const finished = item.done_at ? new Date(item.done_at).getTime() : 0;
    const due = dueText(item, today);
    return {
      id: item.id,
      title: item.title,
      ref: itemRef(item.ref_number),
      state: item.state,
      doneRank: finished,
      old: done && finished < recentFrom,
      project: item.project?.name ?? null,
      projectColor: item.project?.color ?? null,
      due: due.text,
      dueTone: due.tone,
      priority: !done && item.priority ? PRIORITY_LABEL[item.priority] : null,
      kind: item.kind === "todo" ? null : KIND_LABEL[item.kind],
      waitsOn: item.waitsOn,
      holdsUp: item.holdsUp,
    };
  };
  const cards = boardItems(items, { now, sort, project, priority, q }).map(toCard);
  const choices = projects.ok ? projects.value : [];

  return (
    <AppFrame current="/board">
      <div className="page-head">
        <h1>Board</h1>
        <ViewSwitch current="board" />
      </div>
      <form className="filters" method="get" action="/board" aria-label="Filter the board">
        <select name="project" aria-label="Project" className="chip-select" defaultValue={project ?? ""}>
          <option value="">All projects</option>
          <option value={INBOX_FILTER}>Inbox</option>
          {choices.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select name="priority" aria-label="Priority" className="chip-select" defaultValue={priority ?? ""}>
          <option value="">Any priority</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]} priority
            </option>
          ))}
        </select>
        <input type="search" name="q" aria-label="Search titles" className="chip-input board-search" placeholder="Search titles" defaultValue={q ?? ""} maxLength={100} />
        <button type="submit" className="btn btn-small">
          Show
        </button>
      </form>
      {failed && (
        <p role="alert" className="alert">
          Couldn&apos;t load your items. Try again in a moment.
        </p>
      )}
      {cards.length === 0 && !failed ? (
        <p className="board-nothing">
          {filtered ? (
            <>
              Nothing matches these filters. <AppLink href="/board">Show everything</AppLink>
            </>
          ) : (
            "Nothing on the board yet."
          )}{" "}
          {!filtered && (
            <>
              Add an item from <AppLink href="/">Today</AppLink>, the <AppLink href="/inbox">Inbox</AppLink> or a project, and it shows here under Ready. You can also{" "}
              <AppLink href="/import">import a plan</AppLink>.
            </>
          )}
        </p>
      ) : (
        <BoardView cards={cards} />
      )}
    </AppFrame>
  );
}
