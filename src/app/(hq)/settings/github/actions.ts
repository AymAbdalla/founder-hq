"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { HOOK_LABEL_MAX } from "@/lib/github/hook-limits";
import { logEvent } from "@/lib/log";
import { isProjectId } from "@/lib/projects/input";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CreateHookResult = { ok: true; id: string; url: string; secret: string } | { ok: false; message: string };

// HQ's own address as this request saw it, for the payload URL shown to the person.
async function ownOrigin(): Promise<string> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (!/^[A-Za-z0-9.-]+(:[0-9]{1,5})?$/.test(host)) return "https://your-hq-address";
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  const proto = (h.get("x-forwarded-proto") ?? (local ? "http" : "https")).split(",")[0].trim();
  return `${proto === "http" ? "http" : "https"}://${host}`;
}

// Makes a webhook for the signed-in account. The secret comes back in this result only, once:
// it is not stored anywhere the account can read it again.
export async function createHookAction(form: FormData): Promise<CreateHookResult> {
  const raw = form.get("label");
  const label = typeof raw === "string" ? raw.trim() : "";
  if (label === "") return { ok: false, message: "Give the webhook a name, such as the repository it is for." };
  if (label.length > HOOK_LABEL_MAX) return { ok: false, message: `Keep the name to ${HOOK_LABEL_MAX} characters or fewer.` };
  if (/[\u0000-\u001f\u007f]/.test(label)) return { ok: false, message: "The name can only hold plain text on one line." };

  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("create_github_hook", { p_label: label });
  if (error) {
    logEvent("github_hook_create_failed", { code: error.code ?? "unknown" });
    if (error.code === "42501") return { ok: false, message: "Webhooks aren't available in the demo." };
    if (error.message.includes("too_many")) return { ok: false, message: "You can have up to 10 webhooks. Delete one you no longer use first." };
    return { ok: false, message: "Couldn't make the webhook. Try again." };
  }
  const row = (Array.isArray(data) ? data[0] : null) as { id?: string; secret?: string } | null;
  if (!row?.id || !row.secret) return { ok: false, message: "Couldn't make the webhook. Try again." };
  refresh();
  return { ok: true, id: row.id, url: `${await ownOrigin()}/api/github/webhook/${row.id}`, secret: row.secret };
}

// Deletes one of the account's webhooks (row-level security limits it to its own) and, with it,
// that webhook's delivery log. GitHub's next delivery to its address gets "not found".
export async function deleteHookAction(id: string): Promise<void> {
  if (!isProjectId(id)) redirect("/settings/github");
  const db = await createSupabaseServerClient();
  const { error } = await db.from("github_hooks").delete().eq("id", id);
  if (error) logEvent("github_hook_delete_failed", { code: error.code ?? "unknown" });
  else refresh();
  redirect(error ? "/settings/github?error=delete" : "/settings/github");
}
