import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { BoardView, type BoardCard } from "@/components/board-view";
import { dueText } from "@/components/items";
import { requireSignedIn } from "@/components/signed-in";
import { ViewSwitch } from "@/components/view-switch";
import { DONE_WINDOW_DAYS, INBOX_FILTER, boardColumns, parseBoardProject } from "@/lib/items/board";
import { isWaiting, listItems, type Item } from "@/lib/items/data";
import { KIND_LABEL, PRIORITY_LABEL } from "@/lib/items/input";
import { currentSort } from "@/lib/items/sort";
import { listProjects } from "@/lib/projects/data";
import { currentToday, hoursAgo } from "@/lib/time-zone";

export const metadata = { title: "Board · Founder HQ" };

// Plan slice 27: every item of the account in three columns by state (To do, Doing, Done).
// Done shows the last 14 days. Items of archived projects stay out. The project filter lives in
// the address (?project=<id> or ?project=inbox) and works without JavaScript.
export default async function BoardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const project = parseBoardProject((await searchParams).project);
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
  const columns = boardColumns(items, { now: new Date(), sort, project });
  const toCard = (item: Item): BoardCard => {
    const done = item.state === "done";
    const waiting = !done && isWaiting(item) ? item.waitsOn.filter((w) => !w.done).map((w) => w.title).join(", ") : null;
    return {
      id: item.id,
      title: item.title,
      state: item.state,
      project: item.project?.name ?? null,
      due: dueText(item, today).text,
      dueTone: dueText(item, today).tone,
      priority: !done && item.priority ? PRIORITY_LABEL[item.priority] : null,
      kind: item.kind === "todo" ? null : KIND_LABEL[item.kind],
      waitingOn: waiting,
    };
  };
  const cards = [...columns.todo, ...columns.doing, ...columns.done].map(toCard);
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
          {project
            ? "Nothing to show for this choice. Pick another project, or show all projects."
            : "Nothing on the board yet."}{" "}
          {!project && (
            <>
              Add an item from <AppLink href="/">Today</AppLink>, the <AppLink href="/inbox">Inbox</AppLink> or a project, and it shows here under To do. You can also{" "}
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
