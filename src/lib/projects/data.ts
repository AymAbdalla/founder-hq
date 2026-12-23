import "server-only";
import { cache } from "react";
import { logEvent } from "@/lib/log";
import { allRows } from "@/lib/supabase/all-rows";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { nextProjectColor, type ProjectColor } from "./colors";
import type { ProjectFields, ProjectInput, ProjectStatus } from "./input";

// Thin database calls for projects. They run as the signed-in user, so row-level security
// decides what is visible. Errors become plain messages; database text is never passed on.
export type Project = {
  id: string;
  name: string;
  kind: string | null;
  summary: string | null;
  notes: string | null;
  status: ProjectStatus;
  color: ProjectColor | null;
  created_at: string;
  updated_at: string;
};

export type ProjectResult<T> = { ok: true; value: T } | { ok: false; message: string };

const COLUMNS = "id, name, kind, summary, notes, status, color, created_at, updated_at";
const DUPLICATE_NAME = "You already have a project with that name.";
const GENERIC_FAILURE = "Couldn't save the project. Try again.";

function failure(action: string, error: { code?: string }): { ok: false; message: string } {
  logEvent("projects_failed", { action, code: error.code ?? "unknown" });
  return { ok: false, message: error.code === "23505" ? DUPLICATE_NAME : GENERIC_FAILURE };
}

// Every project the account has, loaded at most once per page render: the page, its project
// pickers and the frame's project list all share this one request (React's per-request cache).
const loadAllProjects = cache(async (): Promise<ProjectResult<Project[]>> => {
  const db = await createSupabaseServerClient();
  const { data, error } = await allRows((from, to) =>
    db.from("projects").select(COLUMNS, { count: "exact" }).order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, to),
  );
  if (error) return failure("list", error);
  return { ok: true, value: data as Project[] };
});

export async function listProjects(status?: ProjectStatus): Promise<ProjectResult<Project[]>> {
  const all = await loadAllProjects();
  if (!all.ok || !status) return all;
  return { ok: true, value: all.value.filter((p) => p.status === status) };
}

export async function getProject(id: string): Promise<ProjectResult<Project | null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("projects").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) return failure("get", error);
  return { ok: true, value: (data as Project | null) ?? null };
}

export async function createProject(input: ProjectInput): Promise<ProjectResult<Project>> {
  const db = await createSupabaseServerClient();
  let color = input.color;
  if (color === null) {
    // No colour chosen: take the one the account uses least, so projects start out different.
    const used = await db.from("projects").select("color");
    color = nextProjectColor(used.error ? [] : used.data.map((row) => row.color as string | null));
  }
  const { data, error } = await db.from("projects").insert({ ...input, color }).select(COLUMNS).single();
  if (error) return failure("create", error);
  return { ok: true, value: data as Project };
}

export async function updateProject(id: string, input: ProjectFields): Promise<ProjectResult<Project>> {
  const db = await createSupabaseServerClient();
  // An edit with no colour leaves the colour as it is.
  const { color, ...rest } = input;
  const { data, error } = await db.from("projects").update(color === null ? rest : input).eq("id", id).select(COLUMNS).single();
  if (error) return failure("update", error);
  return { ok: true, value: data as Project };
}

export async function setProjectStatus(id: string, status: ProjectStatus): Promise<ProjectResult<Project>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("projects").update({ status }).eq("id", id).select(COLUMNS).single();
  if (error) return failure("status", error);
  return { ok: true, value: data as Project };
}

// Deletes a project. With keepItems its items move to the Inbox; otherwise they are deleted too (spec P8).
export async function deleteProject(id: string, keepItems: boolean): Promise<ProjectResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("delete_project", { target: id, keep_items: keepItems });
  if (error) return failure("delete", error);
  if (data !== true) return { ok: false, message: "That project doesn't exist." };
  return { ok: true, value: null };
}

export async function countProjectItems(id: string): Promise<ProjectResult<number>> {
  const db = await createSupabaseServerClient();
  const { count, error } = await db.from("items").select("id", { count: "exact", head: true }).eq("project_id", id);
  if (error) return failure("count_items", error);
  return { ok: true, value: count ?? 0 };
}
