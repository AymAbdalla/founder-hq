import "server-only";
import { logEvent } from "@/lib/log";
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
