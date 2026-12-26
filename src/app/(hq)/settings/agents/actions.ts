"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CONNECTION_LABEL_MAX, CONNECTION_LIMIT, KEY_MADE_COOKIE, isAgent, isLevel } from "@/lib/agents/levels";
import { logEvent } from "@/lib/log";
import { ownOrigin } from "@/lib/own-origin";
import { authCookieOptions } from "@/lib/supabase/config";
import { isProjectId } from "@/lib/projects/input";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// What the page shows once, right after a key is made: the key, HQ's agent address, and the
// one-line command for a tool that takes a fixed header. `proof` means "confirm it's you first".
export type KeyResult = { ok: true; label: string; key: string; url: string; command: string } | { ok: false; message: string; proof?: boolean };

const PROOF: KeyResult = { ok: false, proof: true, message: "Confirm it's you first. This is asked when your sign-in is more than a few minutes old." };

async function shown(label: string, key: string): Promise<KeyResult> {
  const url = `${await ownOrigin()}/mcp`;
  return { ok: true, label, key, url, command: `claude mcp add --transport http founder-hq ${url} --header "Authorization: Bearer ${key}"` };
}

function refusal(error: { code?: string; message: string }, action: string): KeyResult {
  logEvent("agent_connection_failed", { action, code: error.code ?? "unknown" });
  if (error.message.includes("needs_proof")) return PROOF;
  if (error.code === "42501") return { ok: false, message: "Agents aren't available in the demo." };
  if (error.message.includes("too_many")) return { ok: false, message: `You can have up to ${CONNECTION_LIMIT} connections. Disconnect one you no longer use first.` };
  return { ok: false, message: "Couldn't do that. Try again." };
}

// Makes a connection for the signed-in account. The key comes back in this result only, once:
// HQ keeps a one-way hash of it and cannot show it again.
export async function createConnectionAction(form: FormData): Promise<KeyResult> {
  const raw = form.get("label");
  const label = typeof raw === "string" ? raw.trim() : "";
  if (label === "") return { ok: false, message: "Give the connection a name, such as the tool and the computer it runs on." };
  if (label.length > CONNECTION_LABEL_MAX) return { ok: false, message: `Keep the name to ${CONNECTION_LABEL_MAX} characters or fewer.` };
  if (/[\u0000-\u001f\u007f]/.test(label)) return { ok: false, message: "The name can only hold plain text on one line." };
  const agent = form.get("agent");
  const level = form.get("level");
  if (!isAgent(agent) || !isLevel(level)) return { ok: false, message: "Choose the tool and what it may do." };

  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("create_agent_connection", { p_label: label, p_agent: agent, p_level: level, p_can_tick: false });
  if (error) return refusal(error, "create");
  const row = (Array.isArray(data) ? data[0] : null) as { id?: string; key?: string } | null;
  if (!row?.id || !row.key) return { ok: false, message: "Couldn't make the connection. Try again." };
  // The refresh below re-runs the connect page so the Agents list is up to date. That page
  // sends the person away when the account is at its limit or the sign-in is no longer fresh,
  // which would take the key off the screen before it was read. This short-lived mark tells
  // the page a key was just made here, so it stays put. The database still enforces both rules.
  (await cookies()).set(KEY_MADE_COOKIE, "1", { ...authCookieOptions, path: "/settings/agents/new", sameSite: "strict", maxAge: 60 });
  refresh();
  return shown(label, row.key);
}

// A new key for a connection. The old one stops working in the same step.
export async function replaceKeyAction(id: string, label: string): Promise<KeyResult> {
  if (!isProjectId(id)) return { ok: false, message: "Couldn't do that. Try again." };
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("replace_agent_key", { p_id: id });
  if (error) return refusal(error, "replace");
  if (typeof data !== "string") return { ok: false, message: "Couldn't make a new key. Try again." };
  refresh();
  return shown(label, data);
}

// Disconnects a connection: its key is refused from the next request on.
export async function disconnectAction(id: string): Promise<void> {
  if (!isProjectId(id)) redirect("/settings/agents");
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("disconnect_agent", { p_id: id });
  if (error) logEvent("agent_connection_failed", { action: "disconnect", code: error.code ?? "unknown" });
  const done = !error && data === true;
  if (done) refresh();
  redirect(done ? "/settings/agents?done=disconnected" : "/settings/agents?error=disconnect");
}

// Changes what a connection may do. Lowering is immediate; raising asks for proof first.
export async function setLevelAction(id: string, form: FormData): Promise<void> {
  const level = form.get("level");
  if (!isProjectId(id) || !isLevel(level)) redirect("/settings/agents?error=level");
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("set_agent_level", { p_id: id, p_level: level, p_can_tick: false });
  if (error?.message.includes("needs_proof")) redirect("/settings/sign-in/confirm?for=agents");
  if (error) logEvent("agent_connection_failed", { action: "level", code: error.code ?? "unknown" });
  const done = !error && data === true;
  if (done) refresh();
  redirect(done ? "/settings/agents?done=level" : "/settings/agents?error=level");
}
