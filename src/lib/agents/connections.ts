import "server-only";
import { logEvent } from "@/lib/log";
import type { ActivityLine } from "@/lib/items/activity";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Agent, Level } from "./levels";

// The signed-in account's own connections. Runs as the signed-in user, so row-level security
// decides what is visible; the key's hash is in no table the account can read.
export type Connection = {
  id: string;
  label: string;
  agent: Agent;
  level: Level;
  can_tick: boolean;
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
  calls_day: string | null;
  calls_count: number;
  // Worked out here, on the server, when the list is read.
  ended: boolean;
  calls_today: number;
};

export async function listConnections(): Promise<{ connections: Connection[]; failed: boolean }> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("agent_connections")
    .select("id, label, agent, level, can_tick, created_at, expires_at, last_used_at, calls_day, calls_count")
    .is("revoked_at", null)
    .order("created_at", { ascending: true });
  if (error) {
    logEvent("agent_connections_failed", { action: "list", code: error.code ?? "unknown" });
    return { connections: [], failed: true };
  }
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const rows = (data ?? []) as Omit<Connection, "ended" | "calls_today">[];
  return {
    connections: rows.map((c) => ({ ...c, ended: new Date(c.expires_at).getTime() <= now.getTime(), calls_today: c.calls_day === today ? c.calls_count : 0 })),
    failed: false,
  };
}

// Did this very sign-in begin in the last five minutes? Asked before showing the connect form.
export async function signedInRecently(): Promise<boolean> {
  const db = await createSupabaseServerClient();
  const { data } = await db.rpc("signed_in_recently");
  return data === true;
}

// The name of the connection that added a task, or null when a person added it. The mark is
// set by the database only (plan slice 40a), and a disconnected tool's name still shows.
export async function addedByLabel(itemId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("items").select("added_by:agent_connections(label)").eq("id", itemId).maybeSingle();
  const by = (data as { added_by: { label: string } | { label: string }[] | null } | null)?.added_by ?? null;
  return (Array.isArray(by) ? by[0]?.label : by?.label) ?? null;
}

// A task's activity, newest first (plan slice 40b). The database writes these lines.
export async function listActivity(itemId: string): Promise<ActivityLine[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("item_activity")
    .select("id, at, actor, action, field, old_value, new_value, undone_at, connection:agent_connections(label)")
    .eq("item_id", itemId)
    .order("seq", { ascending: false })
    .limit(50);
  type Row = Omit<ActivityLine, "label"> & { connection: { label: string } | { label: string }[] | null };
  return ((data ?? []) as unknown as Row[]).map(({ connection, ...line }) => ({ ...line, label: (Array.isArray(connection) ? connection[0]?.label : connection?.label) ?? null }));
}

export type UndoOutcome = "undone" | "removed" | "changed_since" | "already" | "not_found" | "failed";
const UNDO_OUTCOMES: readonly string[] = ["undone", "removed", "changed_since", "already", "not_found"];

// Undoes one line of a tool's doing. The database decides whether it still can.
export async function undoActivity(activityId: string): Promise<UndoOutcome> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("undo_item_activity", { p_id: activityId });
  if (error) logEvent("agent_undo_failed", { code: error.code ?? "unknown" });
  return !error && typeof data === "string" && UNDO_OUTCOMES.includes(data) ? (data as UndoOutcome) : "failed";
}
