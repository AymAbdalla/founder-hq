import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AddItem } from "@/components/add-item";
import { AppFrame } from "@/components/app-frame";
import { pickerProjects } from "@/components/items";
import { requireSignedIn } from "@/components/signed-in";
import { SortSwitch } from "@/components/sort-switch";
import { CardCrumbs, CardFocusGroups, CardGroups, CardNotFound } from "@/components/today-cards";
import { todayIn } from "@/lib/dates";
import { listItems } from "@/lib/items/data";
import { currentSort } from "@/lib/items/sort";
import { cardPageGroups, parseCardAddress, type CardPageGroups } from "@/lib/items/today-cards";
import { cardFocus } from "@/lib/items/today-focus";
import { orderItems } from "@/lib/items/views";
import { listProjects } from "@/lib/projects/data";
import { currentTimeZone } from "@/lib/time-zone";
import type { Item } from "@/lib/items/data";

// The page a Today card opens: /today/high, /today/rest, /today/none and
// /today/project/<id>. The address decides, so no script is needed to get here.
export default async function TodayCardPage({ params }: { params: Promise<{ card?: string[] }> }) {
  await connection();
  await requireSignedIn();
  const { card = [] } = await params;
  if (card.length === 0) redirect("/");
  const target = parseCardAddress(card);
  if (!target) return <CardNotFound failed={false} />;

  const projects = await listProjects();
  if (!projects.ok) return <CardNotFound failed />;
  const project = target.kind === "project" ? projects.value.find((p) => p.id === target.id) : null;
  // Another account's project is invisible to this account, so it lands here like a made-up id.
  if (target.kind === "project" && !project) return <CardNotFound failed={false} />;

  const zone = await currentTimeZone();
  const today = todayIn(zone);
  const sort = await currentSort();
  const [open, picker] = await Promise.all([listItems({ open: true }), pickerProjects()]);
  const items: Item[] = open.ok ? open.value : [];
  const raw = cardPageGroups(items, today, target);
  const groups: CardPageGroups<Item> = {
    overdue: orderItems(raw.overdue, sort),
    today: orderItems(raw.today, sort),
    upcoming: orderItems(raw.upcoming, sort),
    undated: orderItems(raw.undated, sort),
  };
  // A project card opens on what to start, not on a date list. The No project card and the two
  // priority cards keep their date groups.
  const focus = target.kind === "project" ? cardFocus(orderItems(items, sort), today, target.id) : null;
  const total = focus ? focus.all.length : groups.overdue.length + groups.today.length + groups.upcoming.length + groups.undated.length;
  const name = project ? project.name : target.kind === "high" ? "High priority" : target.kind === "rest" ? "Medium and low" : "No project";

  return (
    <AppFrame current="/">
      <CardCrumbs name={name} />
      <div className="page-head project-head">
        {project?.color && <span className="pc-dot" data-pc={project.color} aria-hidden="true" />}
        <h1>{name}</h1>
      </div>
      {(target.kind === "project" || target.kind === "none") &&
        (project?.status === "archived" ? (
          <p className="muted">This project is archived. Reopen it to add items.</p>
        ) : (
          <AddItem projects={picker} defaultProject={project ? project.id : ""} />
        ))}
      {!open.ok && (
        <p role="alert" className="alert">
          Couldn&apos;t load your items. Try again in a moment.
        </p>
      )}
      {total > 1 && <SortSwitch sort={sort} />}
      {focus ? <CardFocusGroups focus={focus} today={today} /> : <CardGroups groups={groups} today={today} target={target} />}
    </AppFrame>
  );
}
