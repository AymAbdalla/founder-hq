import { AppLink } from "@/components/app-link";
import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { ItemForm } from "@/components/item-form";
import { ItemNotFound, dueText, loadItem, pickerProjects } from "@/components/items";
import { requireSignedIn } from "@/components/signed-in";
import { addedByLabel, listActivity } from "@/lib/agents/connections";
import { canUndo, describeActivity } from "@/lib/items/activity";
import { listItems } from "@/lib/items/data";
import { KIND_LABEL, PRIORITY_LABEL, STATE_LABEL, itemRef } from "@/lib/items/input";
import { currentTimeZone, currentToday } from "@/lib/time-zone";
import { addHoldAction, addWaitAction, removeHoldAction, removeWaitAction, setDoneFromPageAction, undoActivityAction, updateItemAction } from "../actions";

export const metadata = { title: "Item · Founder HQ" };

const ERRORS: Record<string, string> = {
  done: "Couldn't change the item. Try again.",
  delete: "Couldn't delete the item. Try again.",
  "wait-cycle": "That would make these items wait on each other.",
  "wait-self": "An item can't wait on itself.",
  "wait-pick": "Choose an item to wait on.",
  "hold-pick": "Choose an item that waits on this one.",
  wait: "Couldn't add that. Try again.",
  "wait-remove": "Couldn't remove that. Try again.",
  undo: "Couldn't undo that. Try again.",
  "undo-changed": "Not undone: that part of the item has been changed again since, so it was left as it is.",
  "undo-already": "That was already undone.",
};
const NOTES: Record<string, string> = { undone: "Undone. The item is back to how it was before that change." };

// Spec P10 to P12 and "Waiting on": one item, every field editable, the items it waits on,
// and the way to delete it.
export default async function ItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; done?: string }> }) {
  await connection();
  await requireSignedIn();
  const { id } = await params;
  const { error, done: note } = await searchParams;
  const { item, failed } = await loadItem(id);
  if (!item) return <ItemNotFound failed={failed} />;

  const [projects, open, today, addedBy, activity] = await Promise.all([pickerProjects(), listItems({ open: true }), currentToday(), addedByLabel(item.id), listActivity(item.id)]);
  const timeZone = await currentTimeZone();
  const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
  const message = error && Object.hasOwn(ERRORS, error) ? ERRORS[error] : null;
  const done = item.done_at !== null;
  const due = dueText(item, today);
  const waitingOn = item.waitsOn.filter((w) => !w.done);
  const already = new Set(item.waitsOn.map((w) => w.id));
  const candidates = (open.ok ? open.value : []).filter((o) => o.id !== item.id && !already.has(o.id));
  const byProject = (list: typeof candidates) => {
    const map = new Map<string, typeof candidates>();
    for (const c of list) {
      const key = c.project?.name ?? "Inbox";
      map.set(key, [...(map.get(key) ?? []), c]);
    }
    return [...map.entries()];
  };
  const groups = byProject(candidates);
  const holdingUp = item.holdsUp.filter((h) => !h.done);
  const held = new Set(item.holdsUp.map((h) => h.id));
  const holdGroups = byProject((open.ok ? open.value : []).filter((o) => o.id !== item.id && !held.has(o.id)));

  return (
    <AppFrame current={item.project ? "/projects" : "/inbox"} project={item.project?.id}>
      <nav className="crumbs" aria-label="Breadcrumb">
        {item.project ? <AppLink href={`/projects/${item.project.id}`}>{item.project.name}</AppLink> : <AppLink href="/inbox">Inbox</AppLink>} / <span>{KIND_LABEL[item.kind]}</span>
      </nav>
      <div className="page-head item-head">
        <h1>{item.title}</h1>
      </div>
      {message && (
        <p role="alert" className="alert">
          {message}
        </p>
      )}
      {note && Object.hasOwn(NOTES, note) && (
        <p role="status" className="status">
          {NOTES[note]}
        </p>
      )}
      <p className="facts">
        <span>{done ? "Done" : "Open"}</span>
        {item.state === "doing" && <span>{STATE_LABEL.doing}</span>}
        <span className="ref">{itemRef(item.ref_number)}</span>
        <span>{KIND_LABEL[item.kind]}</span>
        {item.priority && <span>{PRIORITY_LABEL[item.priority]} priority</span>}
        {due.text && <span className={due.tone}>{due.text}</span>}
        {addedBy && <span>Added by {addedBy}</span>}
        {!done && waitingOn.length > 0 && <span>Waiting on: {waitingOn.map((w) => w.title).join(", ")}</span>}
        {!done && holdingUp.length > 0 && <span>Holding up: {holdingUp.map((h) => h.title).join(", ")}</span>}
      </p>
      <div className="actions">
        <form action={setDoneFromPageAction.bind(null, item.id, !done)}>
          <button type="submit" className="btn btn-small">
            {done ? "Reopen" : "Mark done"}
          </button>
        </form>
        <AppLink href={`/items/${item.id}/delete`} className="btn btn-small btn-quiet-danger">
          Delete
        </AppLink>
      </div>

      <ItemForm
        // After an undo the form starts again from the saved values, so the text the tool
        // wrote is not still sitting in the box waiting to be saved back.
        key={note === "undone" ? item.updated_at : "form"}
        save={updateItemAction.bind(null, item.id)}
        projects={projects}
        currentProject={item.project ? { id: item.project.id, name: item.project.name } : null}
        initial={{
          title: item.title,
          state: item.state,
          kind: item.kind,
          priority: item.priority ?? "",
          project: item.project_id ?? "",
          date: item.due_date ?? "",
          time: item.due_time ?? "",
          notes: item.notes ?? "",
        }}
      />

      <section className="waits" aria-labelledby="waits-head">
        <h2 id="waits-head">Waiting on</h2>
        {item.waitsOn.length === 0 ? (
          <p className="empty-row">Not waiting on anything.</p>
        ) : (
          <ul className="rows">
            {item.waitsOn.map((w) => (
              <li key={w.id} className={w.done ? "row done" : "row"}>
                <span className="row-main">
                  <AppLink className="title" href={`/items/${w.id}`}>
                    {w.title}
                  </AppLink>
                </span>
                <span className="due">{w.done ? "Done" : "Open"}</span>
                <form action={removeWaitAction.bind(null, item.id, w.id)}>
                  <button type="submit" className="link-btn" aria-label={`Stop waiting on ${w.title}`}>
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {groups.length > 0 ? (
          <form action={addWaitAction.bind(null, item.id)} className="wait-add">
            <label htmlFor="waits-on">Item to wait on</label>
            <select id="waits-on" name="waitsOn" className="chip-select" defaultValue="">
              <option value="" disabled>
                Choose an open item
              </option>
              {groups.map(([name, list]) => (
                <optgroup key={name} label={name}>
                  {list.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button type="submit" className="btn btn-small">
              Add
            </button>
          </form>
        ) : (
          <p className="muted small">No other open items to wait on.</p>
        )}
        <p className="muted small">It shows in Today again once every item it waits on is done.</p>
      </section>

      <section className="waits" aria-labelledby="holds-head">
        <h2 id="holds-head">Holding up</h2>
        {item.holdsUp.length === 0 ? (
          <p className="empty-row">Nothing is waiting on this.</p>
        ) : (
          <ul className="rows">
            {item.holdsUp.map((h) => (
              <li key={h.id} className={h.done ? "row done" : "row"}>
                <span className="row-main">
                  <AppLink className="title" href={`/items/${h.id}`}>
                    {h.title}
                  </AppLink>
                </span>
                <span className="due">{h.done ? "Done" : "Open"}</span>
                <form action={removeHoldAction.bind(null, item.id, h.id)}>
                  <button type="submit" className="link-btn" aria-label={`${h.title} no longer waits on this`}>
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {holdGroups.length > 0 && (
          <form action={addHoldAction.bind(null, item.id)} className="hold-add">
            <label htmlFor="holds-up">Item that waits on this</label>
            <select id="holds-up" name="waiter" className="chip-select" defaultValue="">
              <option value="" disabled>
                Choose an open item
              </option>
              {holdGroups.map(([name, list]) => (
                <optgroup key={name} label={name}>
                  {list.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button type="submit" className="btn btn-small">
              Add
            </button>
          </form>
        )}
      </section>

      <section className="waits" aria-labelledby="activity-head">
        <h2 id="activity-head">Activity</h2>
        {activity.length === 0 ? (
          <p className="empty-row">Nothing recorded yet.</p>
        ) : (
          <ul className="rows activity-rows">
            {activity.map((line) => {
              const said = describeActivity(line);
              return (
                <li key={line.id} className={line.undone_at ? "row done" : "row"}>
                  <span className="row-main">
                    <span>
                      <b>{said.who}</b> {said.what}
                      {line.undone_at ? " (undone)" : ""}
                    </span>
                  </span>
                  <span className="due">{when(line.at)}</span>
                  {canUndo(line) &&
                    (line.action === "added" ? (
                      <AppLink className="link-btn" href={`/items/${item.id}/delete`}>
                        Remove this item
                      </AppLink>
                    ) : (
                      <form action={undoActivityAction.bind(null, item.id, line.id)}>
                        <button type="submit" className="link-btn" aria-label={`Undo: ${said.who} ${said.what}`}>
                          Undo
                        </button>
                      </form>
                    ))}
                </li>
              );
            })}
          </ul>
        )}
        <p className="muted small">The newest 50 changes. A change made by an AI tool can be undone here.</p>
      </section>
    </AppFrame>
  );
}
