"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { isDateString, isTimeZone, todayIn } from "@/lib/dates";
import {
  addMustDo,
  addRule,
  createChallenge,
  deleteChallenge,
  deleteRule,
  LAST_MUST_DO,
  NOT_STARTED,
  endChallenge,
  removeMustDo,
  restartChallenge,
  resumePause,
  setTick,
  startPause,
  updateMustDo,
  updateRule,
} from "@/lib/daily/data";
import { isDailyId, isPauseReason, parseChallengeInput, parseMustDoInput, parseRuleInput } from "@/lib/daily/input";
import { currentTimeZone } from "@/lib/time-zone";

// Every action that saves calls refresh(), so tabs remembered in the browser never show old data.
// The account is never sent from the browser: every call runs as the signed-in account.
export type SaveResult = { ok: true; id: string } | { ok: false; problems: string[] };
export type FormResult = { ok: true } | { ok: false; problems: string[] };
export type RowResult = { ok: true } | { ok: false; message: string };

function text(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === "string" ? value : undefined;
}

export async function createChallengeAction(form: FormData): Promise<SaveResult> {
  const titles = form.getAll("mustTitle");
  const areas = form.getAll("mustArea");
  const links = form.getAll("mustLink");
  const mustDos = titles.map((title, n) => ({ title, area: areas[n], link: links[n] }));
  const zone = await currentTimeZone();
  const tz = text(form, "tz");
  // "Today" for the check on the start date is today in the zone the challenge will use.
  const challengeZone = isTimeZone(tz) ? tz : zone;
  const parsed = parseChallengeInput({ name: text(form, "name"), length: text(form, "length"), start: text(form, "start"), tz, mustDos }, todayIn(challengeZone), zone);
  if (!parsed.ok) return { ok: false, problems: parsed.problems };
  const saved = await createChallenge(parsed.value);
  if (!saved.ok) return { ok: false, problems: [saved.message] };
  refresh();
  return { ok: true, id: saved.value.id };
}

// The checkbox on a must-do. `day` is the day being changed; the server decides whether it may be.
export async function tickAction(mustDoId: string, day: string, on: boolean): Promise<RowResult> {
  if (!isDailyId(mustDoId) || !isDateString(day) || typeof on !== "boolean") return { ok: false, message: "That must-do doesn't exist." };
  const saved = await setTick(mustDoId, day, on);
  if (!saved.ok) return { ok: false, message: saved.message };
  refresh();
  return { ok: true };
}

export async function addMustDoAction(challengeId: string, form: FormData): Promise<FormResult> {
  if (!isDailyId(challengeId)) return { ok: false, problems: ["That challenge doesn't exist."] };
  const parsed = parseMustDoInput({ title: text(form, "title"), area: text(form, "area"), link: text(form, "link") });
  if (!parsed.ok) return { ok: false, problems: parsed.problems };
  const saved = await addMustDo(challengeId, parsed.value);
  if (!saved.ok) return { ok: false, problems: [saved.message] };
  refresh();
  return { ok: true };
}

export async function updateMustDoAction(id: string, form: FormData): Promise<FormResult> {
  if (!isDailyId(id)) return { ok: false, problems: ["That must-do doesn't exist."] };
  const parsed = parseMustDoInput({ title: text(form, "title"), area: text(form, "area"), link: text(form, "link") });
  if (!parsed.ok) return { ok: false, problems: parsed.problems };
  const saved = await updateMustDo(id, parsed.value);
  if (!saved.ok) return { ok: false, problems: [saved.message] };
  refresh();
  return { ok: true };
}

// Buttons that save and come back to the page they were on. A failure comes back with ?problem=.
function back(where: string, id: string, problem?: string): never {
  const base = where === "list" ? "/daily" : `/daily/challenges/${id}`;
  redirect(problem ? `${base}?problem=${problem}` : base);
}

export async function removeMustDoAction(challengeId: string, mustDoId: string): Promise<void> {
  if (!isDailyId(challengeId) || !isDailyId(mustDoId)) redirect("/daily");
  const saved = await removeMustDo(mustDoId);
  if (saved.ok) refresh();
  back("page", challengeId, saved.ok ? undefined : saved.message === LAST_MUST_DO ? "remove-last" : "remove");
}

export async function pauseAction(challengeId: string, form: FormData): Promise<void> {
  if (!isDailyId(challengeId)) redirect("/daily");
  const from = text(form, "from") === "yesterday" ? "yesterday" : "today";
  const reason = text(form, "reason");
  if (!isPauseReason(reason)) back("page", challengeId, "pause-reason");
  const saved = await startPause(challengeId, from, reason);
  if (saved.ok) refresh();
  back("page", challengeId, saved.ok ? undefined : saved.message === NOT_STARTED ? "pause-early" : "pause");
}

export async function resumeAction(challengeId: string, where: string): Promise<void> {
  if (!isDailyId(challengeId)) redirect("/daily");
  const saved = await resumePause(challengeId);
  if (saved.ok) refresh();
  back(where === "list" ? "list" : "page", challengeId, saved.ok ? undefined : "resume");
}

export async function endChallengeAction(challengeId: string): Promise<void> {
  if (!isDailyId(challengeId)) redirect("/daily");
  const saved = await endChallenge(challengeId);
  if (saved.ok) refresh();
  back("page", challengeId, saved.ok ? undefined : "end");
}

export async function restartChallengeAction(challengeId: string): Promise<void> {
  if (!isDailyId(challengeId)) redirect("/daily");
  const saved = await restartChallenge(challengeId);
  if (!saved.ok) back("page", challengeId, "restart");
  refresh();
  redirect(`/daily/challenges/${saved.value.id}`);
}

export async function deleteChallengeAction(challengeId: string): Promise<void> {
  if (!isDailyId(challengeId)) redirect("/daily");
  const saved = await deleteChallenge(challengeId);
  if (!saved.ok) redirect(`/daily/challenges/${challengeId}/delete?problem=delete`);
  refresh();
  redirect("/daily");
}

export async function addRuleAction(form: FormData): Promise<FormResult> {
  const parsed = parseRuleInput({ area: text(form, "area"), body: text(form, "body") });
  if (!parsed.ok) return { ok: false, problems: parsed.problems };
  const saved = await addRule(parsed.value);
  if (!saved.ok) return { ok: false, problems: [saved.message] };
  refresh();
  return { ok: true };
}

export async function updateRuleAction(id: string, form: FormData): Promise<FormResult> {
  if (!isDailyId(id)) return { ok: false, problems: ["That rule doesn't exist."] };
  const parsed = parseRuleInput({ area: text(form, "area"), body: text(form, "body") });
  if (!parsed.ok) return { ok: false, problems: parsed.problems };
  const saved = await updateRule(id, parsed.value);
  if (!saved.ok) return { ok: false, problems: [saved.message] };
  refresh();
  return { ok: true };
}

export async function deleteRuleAction(id: string): Promise<void> {
  if (!isDailyId(id)) redirect("/daily");
  const saved = await deleteRule(id);
  if (saved.ok) refresh();
  redirect(saved.ok ? "/daily" : "/daily?problem=rule");
}
