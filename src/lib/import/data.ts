import "server-only";
import { logEvent } from "@/lib/log";
import { getProject } from "@/lib/projects/data";
import { isProjectId } from "@/lib/projects/input";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { importKey } from "./key";
import { importNote, type PlanLine } from "./plan";

// Database calls for plan import. They run as the signed-in account, so row-level security
// decides what is visible and what can be saved. Errors become plain messages.
export const INBOX = "inbox";
const BATCH = 100;
const FAILED = "Couldn't save the items. Try again; lines already saved won't be added twice.";

export type Target = { key: string; projectId: string | null; name: string; href: string };
export type TargetResult = { ok: true; value: Target } | { ok: false; message: string };

// The chosen place: the Inbox, or one of the account's own projects that is not archived.
export async function resolveTarget(choice: string): Promise<TargetResult> {
  if (choice === "" || choice === INBOX) return { ok: true, value: { key: INBOX, projectId: null, name: "the Inbox", href: "/inbox" } };
  if (!isProjectId(choice)) return { ok: false, message: "Choose a project from the list, or the Inbox." };
  const found = await getProject(choice);
  if (!found.ok) return { ok: false, message: "Couldn't check that project. Try again." };
  if (!found.value) return { ok: false, message: "That project doesn't exist." };
  if (found.value.status === "archived") return { ok: false, message: "That project is archived. Reopen it to add items." };
  return { ok: true, value: { key: found.value.id, projectId: found.value.id, name: found.value.name, href: `/projects/${found.value.id}` } };
}

export type Keyed = PlanLine & { key: string };
export function withKeys(target: Target, items: PlanLine[]): Keyed[] {
  return items.map((item) => ({ ...item, key: importKey(target.key, item.full) }));
}

// `db` is only passed by tests, which act as a test account without a browser session.
type Db = Pick<Awaited<ReturnType<typeof createSupabaseServerClient>>, "from">;
type Result<T> = { ok: true; value: T } | { ok: false; message: string };

// Which of these keys already belong to an item of the account.
export async function existingKeys(keys: string[], db?: Db): Promise<Result<Set<string>>> {
  db ??= await createSupabaseServerClient();
  const found = new Set<string>();
  for (let i = 0; i < keys.length; i += BATCH) {
    const { data, error } = await db.from("items").select("import_key").in("import_key", keys.slice(i, i + BATCH));
    if (error) {
      logEvent("import_failed", { action: "check", code: error.code ?? "unknown" });
      return { ok: false, message: "Couldn't check what was already imported. Try again." };
    }
    for (const row of data) if (row.import_key) found.add(row.import_key);
  }
  return { ok: true, value: found };
}

// Saves the lines as to-dos with no date. A key the account already has is skipped without
// failing the rest, so a second import, or two at once, adds each line once. Returns how many were added.
export async function saveImport(target: Target, items: Keyed[], fileName: string | null, db?: Db): Promise<Result<number>> {
  db ??= await createSupabaseServerClient();
  let added = 0;
  for (let i = 0; i < items.length; i += BATCH) {
    const rows = items.slice(i, i + BATCH).map((item) => ({
      title: item.title,
      kind: "todo",
      notes: importNote(fileName, item.heading),
      project_id: target.projectId,
      due_date: null,
      due_time: null,
      import_key: item.key,
    }));
    const { data, error } = await db.from("items").upsert(rows, { onConflict: "account_id,import_key", ignoreDuplicates: true }).select("id");
    if (error) {
      logEvent("import_failed", { action: "save", code: error.code ?? "unknown", added });
      return { ok: false, message: added > 0 ? `${FAILED} ${added} were saved before it stopped.` : FAILED };
    }
    added += data.length;
  }
  logEvent("import_saved", { count: added });
  return { ok: true, value: added };
}
