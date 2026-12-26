import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Security rule S2: the only place the master database key is read.
// - `server-only` makes the build fail if browser code imports this file.
// - Lint bans reading the key, or creating Supabase clients, anywhere else.
// - The master client never leaves this file except through adminForAccount,
//   which requires the account it works for.
//
// Open for slice 4: AI tool and helper routes must run *as* the account so row-level
// security still applies. Until that is designed, nothing calls adminForAccount.
const ACCOUNT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type AccountAdmin = {
  readonly accountId: string;
  readonly db: SupabaseClient;
};

function masterClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set.");
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function adminForAccount(accountId: string): AccountAdmin {
  if (!ACCOUNT_ID.test(accountId)) {
    throw new Error("adminForAccount needs a real account id.");
  }
  return { accountId, db: masterClient() };
}

// Security rule S5: records a sign-in event against an address's limits, or says why not.
// Only HQ's server may call the database function. It runs before anyone is signed in,
// so there is no account yet, and it touches no account data. Returns the database's
// answer: "ok", or a reason such as "wait_minute".
export type SignInEvent = "email_sent" | "code_attempt";

export async function allowSignInEvent(kind: SignInEvent, email: string): Promise<{ answer: string | null; failed: boolean }> {
  const { data, error } = await masterClient().rpc("allow_sign_in_event", { p_kind: kind, p_email: email });
  if (error) return { answer: null, failed: true };
  return { answer: typeof data === "string" ? data : null, failed: false };
}

// Plan slice 3: the every-minute notification job. Taking due test notifications off the queue
// is a system task with no account yet, like the sign-in limits above; it reads only the queue's
// ids and owners. Everything after that runs per account through adminForAccount.
export async function claimDueTestNotifications(limit: number): Promise<{ id: string; account_id: string }[]> {
  const { data, error } = await masterClient().rpc("claim_due_test_notifications", { p_limit: limit });
  if (error) throw new Error(`claim failed: ${error.code ?? "unknown"}`);
  return (data ?? []) as { id: string; account_id: string }[];
}

// --- GitHub pull-request webhooks (plan slice 30) ---
// Finds a webhook by the id in its address, before the account is known, like the sign-in
// limits above. Returns the account and the secret to check the signature with, or null when
// there is no such webhook. `failed` means the database could not be asked.
export async function githubHookForDelivery(hookId: string): Promise<{ hook: { accountId: string; secret: string } | null; failed: boolean }> {
  const { data, error } = await masterClient().rpc("github_hook_for_delivery", { p_hook_id: hookId });
  if (error) return { hook: null, failed: true };
  const row = Array.isArray(data) ? data[0] : null;
  if (!row || typeof row.account_id !== "string" || typeof row.secret !== "string") return { hook: null, failed: false };
  return { hook: { accountId: row.account_id, secret: row.secret }, failed: false };
}

export type GithubCandidate = { id: string; refNumber: number; title: string; done: boolean; archived: boolean };

// The account's items that a pull request could mean. Names the account in the call.
export async function githubMatchCandidates(accountId: string, refs: number[], normalizedTitle: string): Promise<GithubCandidate[]> {
  const { data, error } = await adminForAccount(accountId).db.rpc("github_match_candidates", {
    p_account: accountId,
    p_refs: refs,
    p_title: normalizedTitle,
  });
  if (error) throw new Error(`candidates failed: ${error.code ?? "unknown"}`);
  return ((data ?? []) as { id: string; ref_number: number; title: string; done: boolean; archived: boolean }[]).map((r) => ({
    id: r.id,
    refNumber: r.ref_number,
    title: r.title,
    done: r.done,
    archived: r.archived,
  }));
}

export type GithubDelivery = {
  deliveryId: string;
  event: string;
  action: string | null;
  repository: string | null;
  number: number | null;
  title: string | null;
  outcome: "ticked" | "already_done" | "no_match" | "ambiguous" | "ignored";
  itemIds: string[];
};

// Stores a delivery and ticks the named items in one database step, for one account. Returns
// the outcome that was stored, or "duplicate" when this delivery id was already seen.
export async function recordGithubDelivery(accountId: string, hookId: string, d: GithubDelivery): Promise<string> {
  const { data, error } = await adminForAccount(accountId).db.rpc("record_github_delivery", {
    p_account: accountId,
    p_hook: hookId,
    p_delivery: d.deliveryId,
    p_event: d.event,
    p_action: d.action,
    p_repo: d.repository,
    p_number: d.number,
    p_title: d.title,
    p_outcome: d.outcome,
    p_item_ids: d.itemIds,
  });
  if (error || typeof data !== "string") throw new Error(`record failed: ${error?.code ?? "unknown"}`);
  return data;
}

// --- Demo accounts (plan slice 31) ---
// The cap on new demo accounts: at most 60 an hour for the whole site. Like the sign-in limits
// above, it runs before anyone is signed in, so there is no account yet, and it touches no
// account data. Returns the database's answer: "ok" (and records the start), or "busy".
export async function allowDemoStart(): Promise<{ answer: string | null; failed: boolean }> {
  const { data, error } = await masterClient().rpc("allow_demo_start");
  if (error) return { answer: null, failed: true };
  return { answer: typeof data === "string" ? data : null, failed: false };
}

// --- Sign-in providers (plan slice 38) ---
// Whether a custom sign-in provider (such as `custom:claude`) exists and is switched on.
// Supabase lists custom providers only to the master key, so this system question is asked
// here; it runs before anyone is signed in and touches no account data. The answer is kept
// for a minute. Any failure counts as off, so a broken button is never shown.
const customProviderCache = new Map<string, { at: number; on: boolean }>();

export async function customProviderEnabled(identifier: string): Promise<boolean> {
  const cached = customProviderCache.get(identifier);
  if (cached && Date.now() - cached.at < 60_000) return cached.on;
  let on = false;
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (url && key) {
      const response = await fetch(`${url}/auth/v1/admin/custom-providers`, {
        headers: { apikey: key, authorization: `Bearer ${key}` },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        const body = (await response.json()) as { providers?: { identifier?: unknown; enabled?: unknown }[] };
        on = (body.providers ?? []).some((p) => p.identifier === identifier && p.enabled === true);
      }
    }
  } catch {
    on = false;
  }
  customProviderCache.set(identifier, { at: Date.now(), on });
  return on;
}

// --- Agent connections (plan slices 39a to 40b, docs/plans/agent-connection-and-assign.md) ---
// Finds the live connection a key's hash belongs to, before the account is known, like the
// webhook lookup above. `from` is a hash of where the request came from, so repeated wrong
// keys from one place can be slowed. The key itself never reaches the database.
export type AgentLevel = "read" | "add" | "work";
export type AgentConnection = { id: string; accountId: string; label: string; agent: string; level: AgentLevel; canTick: boolean };
export type AgentConnectResult = { outcome: "ok"; connection: AgentConnection } | { outcome: "no" | "wait" | "failed" };

export async function agentConnect(keyHash: string, from: string): Promise<AgentConnectResult> {
  const { data, error } = await masterClient().rpc("agent_connect", { p_key_hash: keyHash, p_from: from });
  if (error) return { outcome: "failed" };
  const row = Array.isArray(data) ? data[0] : null;
  if (row?.outcome === "wait") return { outcome: "wait" };
  if (row?.outcome !== "ok" || typeof row.connection_id !== "string" || typeof row.account_id !== "string") return { outcome: "no" };
  if (row.level !== "read" && row.level !== "add" && row.level !== "work") return { outcome: "no" };
  return {
    outcome: "ok",
    connection: { id: row.connection_id, accountId: row.account_id, label: String(row.label ?? ""), agent: String(row.agent ?? "other"), level: row.level, canTick: row.can_tick === true },
  };
}

// The database functions a tool's request may run. Nothing else can be named.
export const AGENT_FUNCTIONS = ["agent_list_projects", "agent_find_tasks", "agent_get_task", "agent_add_task", "agent_add_note"] as const;
export type AgentFunction = (typeof AGENT_FUNCTIONS)[number];
// The reasons a function refuses in words of its own; anything else is a failure.
export const AGENT_REFUSALS = ["not_connected", "level_too_low", "slow_down", "not_found", "bad_input", "archived_project"] as const;
export type AgentRefusal = (typeof AGENT_REFUSALS)[number];
export type AgentRunResult = { ok: true; data: unknown } | { ok: false; refused: AgentRefusal } | { ok: false; failed: true };

// Runs one tool for one connection of one account. Each function checks the connection again
// and reads the account and level from HQ's own record.
export async function agentRun(accountId: string, connectionId: string, fn: AgentFunction, args: Record<string, unknown>): Promise<AgentRunResult> {
  if (!AGENT_FUNCTIONS.includes(fn)) return { ok: false, failed: true };
  const { data, error } = await adminForAccount(accountId).db.rpc(fn, { p_connection: connectionId, ...args });
  if (!error) return { ok: true, data };
  const refused = AGENT_REFUSALS.find((r) => error.code === "P0001" && error.message === r);
  return refused ? { ok: false, refused } : { ok: false, failed: true };
}

// Writes down one refused call for a connection, so refusals use up the minute's limit like
// any other call. A refusal inside the database undoes its own count, hence this separate step.
export async function agentCountRefusal(accountId: string, connectionId: string, isChange: boolean): Promise<void> {
  await adminForAccount(accountId).db.rpc("agent_count_refusal", { p_connection: connectionId, p_is_change: isChange });
}
