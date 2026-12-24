import "server-only";
import { cache } from "react";
import { addDays, todayIn } from "@/lib/dates";
import { logEvent } from "@/lib/log";
import { allRows } from "@/lib/supabase/all-rows";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type Area, type ChallengeInput, type MustDoInput, type PauseReason, type RuleInput } from "./input";
import { canChangeTick, computeProgress, type Progress } from "./progress";

// Thin database calls for Daily. Every call runs as the signed-in account, so row-level security
// decides what is visible; the account id is never sent from the browser. Errors become plain
// messages and database text is never passed on.
export type Challenge = {
  id: string;
  name: string;
  length_days: number;
  start_date: string;
  tracked_from: string;
  time_zone: string;
  ended_on: string | null;
};
export type MustDo = { id: string; challenge_id: string; title: string; area: Area | null; link: string | null; position: number; added_on: string; removed_on: string | null };
export type Pause = { id: string; challenge_id: string; start_day: string; end_day: string | null; reason: PauseReason };
export type Tick = { must_do_id: string; day: string };
export type Rule = { id: string; area: Area; body: string; position: number };
export type ChallengeView = {
  challenge: Challenge;
  mustDos: MustDo[]; // every must-do, removed ones too (past days are judged by them)
  ticks: Tick[];
  pauses: Pause[];
  today: string; // today's date in the challenge's own time zone
  progress: Progress;
  openPause: Pause | null;
};
export type DailyResult<T> = { ok: true; value: T } | { ok: false; message: string };

const GENERIC = "Couldn't save that. Try again.";
const MISSING = "That doesn't exist.";
export const LAST_MUST_DO = "A challenge needs at least one must-do. Add another first, or end the challenge.";
export const NOT_STARTED = "This challenge hasn't started yet, so there is nothing to pause.";
type Failed = { ok: false; message: string };
function failure(action: string, error: { code?: string }, message = GENERIC): Failed {
  logEvent("daily_failed", { action, code: error.code ?? "unknown" });
  return { ok: false, message };
}

type Db = Awaited<ReturnType<typeof createSupabaseServerClient>>;
const CHALLENGE_COLUMNS = "id, name, length_days, start_date, tracked_from, time_zone, ended_on";
const MUST_DO_COLUMNS = "id, challenge_id, title, area, link, position, added_on, removed_on";
const PAUSE_COLUMNS = "id, challenge_id, start_day, end_day, reason";

export function buildView(challenge: Challenge, mustDos: MustDo[], ticks: Tick[], pauses: Pause[], now: Date = new Date()): ChallengeView {
  const today = todayIn(challenge.time_zone, now);
  const progress = computeProgress({ challenge, mustDos, ticks, pauses, today });
  const openPause = pauses.find((p) => p.end_day === null) ?? null;
  return { challenge, mustDos: [...mustDos].sort((a, b) => a.position - b.position || a.title.localeCompare(b.title)), ticks, pauses, today, progress, openPause };
}

// Every challenge of the account with what its progress needs, newest first. Asked for with no
// id, the answer is shared within one page render, so Today's Daily card and its Achievements
// card read the tables once between them.
export function loadChallenges(only?: string): Promise<DailyResult<ChallengeView[]>> {
  return only ? readChallenges(only) : readAllChallenges();
}

const readAllChallenges = cache(() => readChallenges());

async function readChallenges(only?: string): Promise<DailyResult<ChallengeView[]>> {
  const db = await createSupabaseServerClient();
  const challengesQuery = db.from("daily_challenges").select(CHALLENGE_COLUMNS).order("created_at", { ascending: false }).order("id");
  const [challenges, mustDos, pauses, ticks] = await Promise.all([
    only ? challengesQuery.eq("id", only) : challengesQuery,
    (only ? db.from("daily_must_dos").select(MUST_DO_COLUMNS).eq("challenge_id", only) : db.from("daily_must_dos").select(MUST_DO_COLUMNS)).order("position").order("id"),
    (only ? db.from("daily_pauses").select(PAUSE_COLUMNS).eq("challenge_id", only) : db.from("daily_pauses").select(PAUSE_COLUMNS)).order("start_day").order("id"),
    allRows<Tick>((from, to) =>
      db.from("daily_ticks").select("must_do_id, day", { count: "exact" }).order("must_do_id").order("day").range(from, to) as unknown as PromiseLike<{
        data: Tick[] | null;
        error: { code?: string } | null;
        count: number | null;
      }>,
    ),
  ]);
  if (challenges.error) return failure("list_challenges", challenges.error);
  if (mustDos.error) return failure("list_must_dos", mustDos.error);
  if (pauses.error) return failure("list_pauses", pauses.error);
  if (ticks.error) return failure("list_ticks", ticks.error);
  const now = new Date();
  const views = (challenges.data as Challenge[]).map((c) => {
    const own = (mustDos.data as MustDo[]).filter((m) => m.challenge_id === c.id);
    const ids = new Set(own.map((m) => m.id));
    return buildView(c, own, ticks.data.filter((t) => ids.has(t.must_do_id)), (pauses.data as Pause[]).filter((p) => p.challenge_id === c.id), now);
  });
  return { ok: true, value: views };
}

export async function getChallengeView(id: string): Promise<DailyResult<ChallengeView | null>> {
  const loaded = await loadChallenges(id);
  if (!loaded.ok) return loaded;
  return { ok: true, value: loaded.value[0] ?? null };
}

export async function listRules(): Promise<DailyResult<Rule[]>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("daily_rules").select("id, area, body, position").order("position").order("created_at").order("id");
  if (error) return failure("list_rules", error);
  return { ok: true, value: data as Rule[] };
}

// ---- challenges

function laterOf(a: string, b: string): string {
  return a > b ? a : b;
}

async function insertMustDos(db: Db, challengeId: string, mustDos: MustDoInput[], addedOn: string, firstPosition = 0): Promise<{ code?: string; message?: string } | null> {
  if (mustDos.length === 0) return null;
  const { error } = await db.from("daily_must_dos").insert(mustDos.map((m, n) => ({ challenge_id: challengeId, title: m.title, area: m.area, link: m.link, position: firstPosition + n, added_on: addedOn })));
  return error ?? null;
}

// A new challenge. Tracking starts on the later of the start date and today (in its own zone):
// earlier days are credited, not judged.
export async function createChallenge(input: ChallengeInput, now: Date = new Date()): Promise<DailyResult<{ id: string }>> {
  const db = await createSupabaseServerClient();
  const trackedFrom = laterOf(input.start_date, todayIn(input.time_zone, now));
  const { data, error } = await db
    .from("daily_challenges")
    .insert({ name: input.name, length_days: input.length_days, start_date: input.start_date, tracked_from: trackedFrom, time_zone: input.time_zone })
    .select("id")
    .single();
  if (error) return failure("create_challenge", error, error.message.includes("a demo account holds") ? "A demo account can hold up to 10 challenges." : GENERIC);
  const bad = await insertMustDos(db, data.id, input.mustDos, trackedFrom);
  if (bad) {
    await db.from("daily_challenges").delete().eq("id", data.id);
    return failure("create_must_dos", bad);
  }
  return { ok: true, value: { id: data.id } };
}

// "Start again": a fresh copy with the same must-dos (the ones still in force), starting today.
export async function restartChallenge(id: string, now: Date = new Date()): Promise<DailyResult<{ id: string }>> {
  const found = await getChallengeView(id);
  if (!found.ok) return found;
  if (!found.value) return { ok: false, message: MISSING };
  const { challenge, mustDos } = found.value;
  const today = todayIn(challenge.time_zone, now);
  return createChallenge(
    {
      name: challenge.name,
      length_days: challenge.length_days,
      start_date: today,
      time_zone: challenge.time_zone,
      mustDos: mustDos.filter((m) => m.removed_on === null).map((m) => ({ title: m.title, area: m.area, link: m.link })),
    },
    now,
  );
}

export async function endChallenge(id: string, now: Date = new Date()): Promise<DailyResult<null>> {
  const found = await getChallengeView(id);
  if (!found.ok) return found;
  if (!found.value) return { ok: false, message: MISSING };
  const db = await createSupabaseServerClient();
  const { error } = await db.from("daily_challenges").update({ ended_on: todayIn(found.value.challenge.time_zone, now) }).eq("id", id).is("ended_on", null);
  if (error) return failure("end_challenge", error);
  return { ok: true, value: null };
}

export async function deleteChallenge(id: string): Promise<DailyResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("daily_challenges").delete().eq("id", id).select("id");
  if (error) return failure("delete_challenge", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING };
  return { ok: true, value: null };
}

// ---- ticks

// Ticks or unticks one must-do on one day. HQ's server decides which days are allowed: today and
// yesterday in the challenge's own zone, not before tracking began, only where the must-do was
// required, and not once the challenge is ended.
export async function setTick(mustDoId: string, day: string, on: boolean, now: Date = new Date()): Promise<DailyResult<null>> {
  const db = await createSupabaseServerClient();
  const found = await db.from("daily_must_dos").select(`${MUST_DO_COLUMNS}, challenge:daily_challenges(${CHALLENGE_COLUMNS})`).eq("id", mustDoId).maybeSingle();
  if (found.error) return failure("tick_lookup", found.error);
  if (!found.data) return { ok: false, message: MISSING };
  const row = found.data as unknown as MustDo & { challenge: Challenge | Challenge[] | null };
  const challenge = Array.isArray(row.challenge) ? (row.challenge[0] ?? null) : row.challenge;
  if (!challenge) return { ok: false, message: MISSING };
  if (challenge.ended_on !== null) return { ok: false, message: "This challenge has ended." };
  const problem = canChangeTick({ day, today: todayIn(challenge.time_zone, now), trackedFrom: challenge.tracked_from, mustDo: row });
  if (problem) return { ok: false, message: problem };
  if (on) {
    const { error } = await db.from("daily_ticks").insert({ must_do_id: mustDoId, day });
    if (error && error.code !== "23505") return failure("tick", error);
  } else {
    const { error } = await db.from("daily_ticks").delete().eq("must_do_id", mustDoId).eq("day", day);
    if (error) return failure("untick", error);
  }
  return { ok: true, value: null };
}

// ---- must-dos

export async function addMustDo(challengeId: string, input: MustDoInput, now: Date = new Date()): Promise<DailyResult<null>> {
  const found = await getChallengeView(challengeId);
  if (!found.ok) return found;
  if (!found.value) return { ok: false, message: MISSING };
  const { challenge, mustDos } = found.value;
  if (challenge.ended_on !== null) return { ok: false, message: "This challenge has ended." };
  const db = await createSupabaseServerClient();
  const addedOn = laterOf(challenge.tracked_from, todayIn(challenge.time_zone, now));
  const position = mustDos.reduce((max, m) => Math.max(max, m.position), -1) + 1;
  const bad = await insertMustDos(db, challengeId, [input], addedOn, position);
  if (bad) return failure("add_must_do", bad, bad.message?.includes("a demo account holds") ? "A demo account can hold up to 100 must-dos." : GENERIC);
  return { ok: true, value: null };
}

export async function updateMustDo(id: string, input: MustDoInput): Promise<DailyResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("daily_must_dos").update({ title: input.title, area: input.area, link: input.link }).eq("id", id).select("id");
  if (error) return failure("update_must_do", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING };
  return { ok: true, value: null };
}

// A must-do added today (or later) is deleted, so it leaves no trace. An older one gets
// removed_on = today, so past days are still judged by what was required then.
export async function removeMustDo(id: string, now: Date = new Date()): Promise<DailyResult<null>> {
  const db = await createSupabaseServerClient();
  const found = await db.from("daily_must_dos").select(`id, challenge_id, added_on, removed_on, challenge:daily_challenges(time_zone)`).eq("id", id).maybeSingle();
  if (found.error) return failure("remove_lookup", found.error);
  if (!found.data) return { ok: false, message: MISSING };
  const row = found.data as unknown as { challenge_id: string; added_on: string; removed_on: string | null; challenge: { time_zone: string } | { time_zone: string }[] | null };
  const zone = (Array.isArray(row.challenge) ? row.challenge[0] : row.challenge)?.time_zone ?? "UTC";
  const today = todayIn(zone, now);
  if (row.removed_on !== null && row.removed_on <= today) return { ok: true, value: null };
  // The last must-do stays: with nothing to tick, no day counts and the day number stops moving.
  const others = await db.from("daily_must_dos").select("id, removed_on").eq("challenge_id", row.challenge_id).neq("id", id);
  if (others.error) return failure("remove_lookup", others.error);
  if (!others.data.some((m) => m.removed_on === null || (m.removed_on as string) > today)) {
    return { ok: false, message: LAST_MUST_DO };
  }
  if (row.added_on >= today) {
    const { error } = await db.from("daily_must_dos").delete().eq("id", id);
    if (error) return failure("remove_must_do", error);
  } else {
    const { error } = await db.from("daily_must_dos").update({ removed_on: today }).eq("id", id);
    if (error) return failure("remove_must_do", error);
  }
  return { ok: true, value: null };
}

// ---- pauses

export async function startPause(challengeId: string, from: "today" | "yesterday", reason: PauseReason): Promise<DailyResult<null>> {
  const found = await getChallengeView(challengeId);
  if (!found.ok) return found;
  if (!found.value) return { ok: false, message: MISSING };
  const { challenge, openPause, today } = found.value;
  if (challenge.ended_on !== null) return { ok: false, message: "This challenge has ended." };
  if (openPause) return { ok: false, message: "This challenge is already paused." };
  const start = from === "yesterday" ? addDays(today, -1) : today;
  if (today < challenge.start_date) return { ok: false, message: NOT_STARTED };
  if (start < challenge.tracked_from) return { ok: false, message: "There is no yesterday to pause yet: this challenge was added today." };
  const db = await createSupabaseServerClient();
  const { error } = await db.from("daily_pauses").insert({ challenge_id: challengeId, start_day: start, reason });
  if (error) return failure("pause", error);
  return { ok: true, value: null };
}

// Resume: days from today count again. A pause that began today is simply removed.
export async function resumePause(challengeId: string): Promise<DailyResult<null>> {
  const found = await getChallengeView(challengeId);
  if (!found.ok) return found;
  if (!found.value) return { ok: false, message: MISSING };
  const { openPause, today } = found.value;
  if (!openPause) return { ok: true, value: null };
  const db = await createSupabaseServerClient();
  const { error } =
    openPause.start_day >= today
      ? await db.from("daily_pauses").delete().eq("id", openPause.id)
      : await db.from("daily_pauses").update({ end_day: addDays(today, -1) }).eq("id", openPause.id);
  if (error) return failure("resume", error);
  return { ok: true, value: null };
}

// ---- rules

export async function addRule(input: RuleInput): Promise<DailyResult<null>> {
  const db = await createSupabaseServerClient();
  const last = await db.from("daily_rules").select("position").order("position", { ascending: false }).limit(1);
  if (last.error) return failure("add_rule", last.error);
  const position = ((last.data?.[0]?.position as number | undefined) ?? -1) + 1;
  const { error } = await db.from("daily_rules").insert({ area: input.area, body: input.body, position });
  if (error) return failure("add_rule", error, error.message.includes("a demo account holds") ? "A demo account can hold up to 100 rules." : GENERIC);
  return { ok: true, value: null };
}

export async function updateRule(id: string, input: RuleInput): Promise<DailyResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("daily_rules").update({ area: input.area, body: input.body }).eq("id", id).select("id");
  if (error) return failure("update_rule", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING };
  return { ok: true, value: null };
}

export async function deleteRule(id: string): Promise<DailyResult<null>> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("daily_rules").delete().eq("id", id).select("id");
  if (error) return failure("delete_rule", error);
  if (!data || data.length === 0) return { ok: false, message: MISSING };
  return { ok: true, value: null };
}
