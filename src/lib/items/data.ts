import "server-only";
import { logEvent } from "@/lib/log";
import { getProject } from "@/lib/projects/data";
import type { ProjectColor } from "@/lib/projects/colors";
import type { ProjectStatus } from "@/lib/projects/input";
import { allRows } from "@/lib/supabase/all-rows";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isItemId, type ItemInput, type ItemKind, type ItemState, type Priority } from "./input";
import { isWaiting } from "./views";

// Thin database calls for items and their "waits on" links. They run as the signed-in user, so
// row-level security decides what is visible. Errors become plain messages; database text is never passed on.
export type WaitRef = { id: string; title: string; done: boolean };
export type Item = {
  id: string;
  project_id: string | null;
  kind: ItemKind;
  priority: Priority | null;
  state: ItemState;
  ref_number: number;
  title: string;
  notes: string | null;
  due_date: string | null;
  due_time: string | null; // 'HH:MM'
  done_at: string | null;
  // When the item last entered Doing; empty in any other state. Set by the database.
  doing_since: string | null;
  created_at: string;
  updated_at: string;
  project: { id: string; name: string; status: ProjectStatus; color: ProjectColor | null } | null;
  waitsOn: WaitRef[]; // every item this one waits on, done or not, ordered by title
  holdsUp: WaitRef[]; // every item that waits on this one, done or not, ordered by title
};
export type ItemResult<T> = { ok: true; value: T } | { ok: false; message: string };

export { isWaiting };

export type ItemFilter = { project?: string; inbox?: boolean; open?: boolean; doneSince?: string };

const COLUMNS = "id, project_id, kind, priority, state, ref_number, title, notes, due_date, due_time, done_at, doing_since, created_at, updated_at, project:projects(id,name,status,color)";
const GENERIC_FAILURE = "Couldn't save the item. Try again.";
const MISSING_ITEM = "That item doesn't exist.";

type Failed = { ok: false; message: string };
function failure(action: string, error: { code?: string }, message = GENERIC_FAILURE): Failed {
  logEvent("items_failed", { action, code: error.code ?? "unknown" });
  return { ok: false, message };
}

type Row = Omit<Item, "waitsOn" | "holdsUp" | "due_time" | "project"> & {
  due_time: string | null;
  project: Item["project"] | Item["project"][];
};

function shape(row: Row, links?: Links): Item {
  const project = Array.isArray(row.project) ? (row.project[0] ?? null) : row.project;
  return { ...row, project, due_time: row.due_time ? row.due_time.slice(0, 5) : null, waitsOn: links?.waits.get(row.id) ?? [], holdsUp: links?.holds.get(row.id) ?? [] };
}

type Db = Awaited<ReturnType<typeof createSupabaseServerClient>>;

type LinkEnd = { id: string; title: string; done_at: string | null } | null;
type WaitRow = { blocker: LinkEnd; waiter: LinkEnd };
// Both directions of every link: what each item waits on, and what waits on each item.
type Links = { waits: Map<string, WaitRef[]>; holds: Map<string, WaitRef[]> };

const ref = (end: NonNullable<LinkEnd>): WaitRef => ({ id: end.id, title: end.title, done: end.done_at !== null });

// Looks up the links, in one request per 1,000: each link comes with both items' titles and
// done state. With `id`, only links that touch that item (it waits, or is waited on); without,
// every link the account has, so a list can load its links at the same time as its items.
async function loadLinks(db: Db, id?: string): Promise<Links | { error: { code?: string } }> {
  const links: Links = { waits: new Map(), holds: new Map() };
  const { data, error } = await allRows<WaitRow>((from, to) => {
    let query = db.from("item_waits").select("blocker:items!waits_on_id(id, title, done_at), waiter:items!item_id(id, title, done_at)", { count: "exact" });
    if (id) query = query.or(`item_id.eq.${id},waits_on_id.eq.${id}`);
    return query.order("item_id").order("waits_on_id").range(from, to) as unknown as PromiseLike<{
      data: WaitRow[] | null;
      error: { code?: string } | null;
      count: number | null;
    }>;
  });
  if (error) return { error };
  const push = (map: Map<string, WaitRef[]>, key: string, value: WaitRef) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  for (const link of data) {
    if (!link.blocker || !link.waiter) continue;
    push(links.waits, link.waiter.id, ref(link.blocker));
    push(links.holds, link.blocker.id, ref(link.waiter));
  }
  for (const map of [links.waits, links.holds]) for (const list of map.values()) list.sort((x, y) => x.title.localeCompare(y.title));
  return links;
}

export async function listItems(filter: ItemFilter = {}): Promise<ItemResult<Item[]>> {
  const db = await createSupabaseServerClient();
  const page = (from: number, to: number) => {
    let query = db.from("items").select(COLUMNS, { count: "exact" });
    if (filter.project) query = query.eq("project_id", filter.project);
    if (filter.inbox) query = query.is("project_id", null);
    if (filter.open) query = query.is("done_at", null);
    if (filter.doneSince) query = query.gte("done_at", filter.doneSince);
    // The id comes last so every page has the same order and no row is skipped or repeated.
    return query
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("due_time", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);
  };
  // Items and every wait link at the same time: one trip to the database instead of two.
  const [{ data, error }, links] = await Promise.all([allRows(page), loadLinks(db)]);
  if (error) return failure("list", error);
  const rows = data as unknown as Row[];
  if ("error" in links) return failure("list_waits", links.error);
  return { ok: true, value: rows.map((r) => shape(r, links)) };
}

export type DoneEntry = { id: string; project_id: string | null; title: string; done_at: string };

// Every item ticked done at or after `since`, newest first, across all pages.
export async function listDone(since: string): Promise<ItemResult<DoneEntry[]>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await allRows<DoneEntry>((from, to) =>
    db
      .from("items")
      .select("id, project_id, title, done_at", { count: "exact" })
      .gte("done_at", since)
      .order("done_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to),
  );
  if (error) return failure("list_done", error);
  return { ok: true, value: data };
}

export async function getItem(id: string): Promise<ItemResult<Item | null>> {
  const db = await createSupabaseServerClient();
  // The item and its wait links at the same time. Another account's item id finds no links,
  // because row-level security hides them, and the item itself comes back empty.
  const [{ data, error }, links] = await Promise.all([db.from("items").select(COLUMNS).eq("id", id).maybeSingle(), isItemId(id) ? loadLinks(db, id) : Promise.resolve<Links>({ waits: new Map(), holds: new Map() })]);
  if (error) return failure("get", error);
  if (!data) return { ok: true, value: null };
  if ("error" in links) return failure("get_waits", links.error);
  return { ok: true, value: shape(data as unknown as Row, links) };
}

// Checks the chosen project exists and, when moving into it, is not archived.
async function checkProject(projectId: string | null, currentProjectId: string | null): Promise<Failed | null> {
  if (projectId === null) return null;
  const found = await getProject(projectId);
  if (!found.ok) return { ok: false, message: GENERIC_FAILURE };
  if (!found.value) return { ok: false, message: "That project doesn't exist." };
  if (found.value.status === "archived" && projectId !== currentProjectId) {
    return { ok: false, message: "That project is archived. Reopen it to add items." };
  }
  return null;
}

export async function createItem(input: ItemInput): Promise<ItemResult<Item>> {
  const refused = await checkProject(input.project_id, null);
  if (refused) return refused;
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("items").insert(input).select(COLUMNS).single();
  if (error) return failure("create", error);
  return { ok: true, value: shape(data as unknown as Row) };
}

export async function updateItem(id: string, input: ItemInput): Promise<ItemResult<Item>> {
  const db = await createSupabaseServerClient();
  const current = await db.from("items").select("project_id").eq("id", id).maybeSingle();
  if (current.error) return failure("update", current.error);
  if (!current.data) return { ok: false, message: MISSING_ITEM };
  const refused = await checkProject(input.project_id, current.data.project_id);
  if (refused) return refused;
  const { data, error } = await db.from("items").update(input).eq("id", id).select("id").maybeSingle();
  if (error) return failure("update", error);
  if (!data) return { ok: false, message: MISSING_ITEM };
  const fresh = await getItem(id);
  if (!fresh.ok) return fresh;
  return fresh.value ? { ok: true, value: fresh.value } : { ok: false, message: MISSING_ITEM };
}

export async function setItemDone(id: string, done: boolean): Promise<ItemResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("items")
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) return failure("done", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING_ITEM };
  return { ok: true, value: null };
}

// Moves an item to a column of the board. The database keeps the done time in step: Done sets it,
// any other state clears it. Nothing else about the item changes.
export async function setItemState(id: string, state: ItemState): Promise<ItemResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("items").update({ state }).eq("id", id).select("id");
  if (error) return failure("state", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING_ITEM };
  return { ok: true, value: null };
}

// Moves an item to another day (the calendar). Only the due date changes: the time, the state and
// everything else stay as they were.
export async function setItemDueDate(id: string, date: string): Promise<ItemResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("items").update({ due_date: date }).eq("id", id).select("id");
  if (error) return failure("due_date", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING_ITEM };
  return { ok: true, value: null };
}

// Sets or clears an item's priority, without touching its other fields (spec P51).
export async function setItemPriority(id: string, priority: Priority | null): Promise<ItemResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("items").update({ priority }).eq("id", id).select("id");
  if (error) return failure("priority", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING_ITEM };
  return { ok: true, value: null };
}

export async function deleteItem(id: string): Promise<ItemResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("items").delete().eq("id", id).select("id");
  if (error) return failure("delete", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING_ITEM };
  return { ok: true, value: null };
}

export async function addWait(itemId: string, waitsOnId: string): Promise<ItemResult<null>> {
  if (itemId === waitsOnId) return { ok: false, message: "An item can't wait on itself." };
  const db = await createSupabaseServerClient();
  const { error } = await db.from("item_waits").insert({ item_id: itemId, waits_on_id: waitsOnId });
  if (error) {
    if (error.code === "23505") return { ok: true, value: null };
    if (error.code === "P0001") return failure("add_wait", error, "That would make these items wait on each other.");
    return failure("add_wait", error);
  }
  return { ok: true, value: null };
}

export async function removeWait(itemId: string, waitsOnId: string): Promise<ItemResult<null>> {
  const db = await createSupabaseServerClient();
  const { error } = await db.from("item_waits").delete().eq("item_id", itemId).eq("waits_on_id", waitsOnId);
  if (error) return failure("remove_wait", error);
  return { ok: true, value: null };
}

// Moves an item to a project (or the Inbox with null), without touching its other fields.
export async function moveItem(id: string, projectId: string | null): Promise<ItemResult<null>> {
  const db = await createSupabaseServerClient();
  const current = await db.from("items").select("project_id").eq("id", id).maybeSingle();
  if (current.error) return failure("move", current.error);
  if (!current.data) return { ok: false, message: MISSING_ITEM };
  const refused = await checkProject(projectId, current.data.project_id);
  if (refused) return refused;
  const { data, error } = await db.from("items").update({ project_id: projectId }).eq("id", id).select("id");
  if (error) return failure("move", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING_ITEM };
  return { ok: true, value: null };
}
