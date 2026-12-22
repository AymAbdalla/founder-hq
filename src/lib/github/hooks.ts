import "server-only";
import { logEvent } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Plan slice 30: the signed-in account's webhooks and delivery log. These run as the signed-in
// user, so row-level security decides what is visible; the secret is not in any table the
// account can read.
export const RECENT_DELIVERIES = 50;

export type Hook = { id: string; label: string; created_at: string; last_delivery_at: string | null };
export type DeliveryRow = {
  id: string;
  event: string;
  action: string | null;
  repository: string | null;
  pr_number: number | null;
  pr_title: string | null;
  outcome: "ticked" | "already_done" | "no_match" | "ambiguous" | "ignored";
  matched_count: number;
  received_at: string;
  item: { title: string } | null;
};

export async function listHooks(): Promise<{ hooks: Hook[]; failed: boolean }> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("github_hooks").select("id, label, created_at, last_delivery_at").order("created_at", { ascending: false });
  if (error) {
    logEvent("github_hooks_failed", { action: "list", code: error.code ?? "unknown" });
    return { hooks: [], failed: true };
  }
  return { hooks: (data ?? []) as Hook[], failed: false };
}

export async function listDeliveries(): Promise<{ rows: DeliveryRow[]; failed: boolean }> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("github_deliveries")
    .select("id, event, action, repository, pr_number, pr_title, outcome, matched_count, received_at, item:items(title)")
    .order("received_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(RECENT_DELIVERIES);
  if (error) {
    logEvent("github_hooks_failed", { action: "deliveries", code: error.code ?? "unknown" });
    return { rows: [], failed: true };
  }
  return { rows: (data ?? []) as unknown as DeliveryRow[], failed: false };
}

// What the log says about one delivery, in plain words. Text from GitHub is only ever placed
// into a string here and shown as text.
export function outcomeText(d: Pick<DeliveryRow, "outcome" | "matched_count" | "item" | "event">): string {
  switch (d.outcome) {
    case "ticked": {
      const title = d.item?.title;
      if (d.matched_count > 1) return title ? `Ticked ${d.matched_count} items, including “${title}”` : `Ticked ${d.matched_count} items`;
      return title ? `Ticked “${title}”` : "Ticked an item (since deleted)";
    }
    case "already_done":
      return "Already done: nothing to tick";
    case "no_match":
      return "No clear match: nothing was ticked";
    case "ambiguous":
      return "Two items have this title, so nothing was ticked";
    case "ignored":
      return d.event === "ping" ? "Ignored: GitHub's test message" : "Ignored: not a merged pull request";
  }
}
