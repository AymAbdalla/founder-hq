// Checks what someone typed into the Daily forms, with the same limits as the database.
// Returns cleaned values, or one plain-words message per problem. Pure.
import { addDays, isDateString, isTimeZone } from "@/lib/dates";
import { startDateProblem } from "./progress";

export const AREAS = ["work", "fitness", "character", "lifestyle"] as const;
export type Area = (typeof AREAS)[number];
export const AREA_LABEL: Record<Area, string> = { work: "Work", fitness: "Fitness", character: "Character", lifestyle: "Lifestyle" };

export const NAME_MAX = 80;
export const TITLE_MAX = 120;
export const LINK_MAX = 500;
export const BODY_MAX = 200;
export const LENGTH_MIN = 1;
export const LENGTH_MAX = 365;
export const PAUSE_REASONS = ["illness", "injury", "other"] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number];

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isDailyId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}
export function isArea(value: unknown): value is Area {
  return typeof value === "string" && (AREAS as readonly string[]).includes(value);
}
export function isPauseReason(value: unknown): value is PauseReason {
  return typeof value === "string" && (PAUSE_REASONS as readonly string[]).includes(value);
}

// Lower case only, the same as the database's check, so the two never disagree.
const LINK = /^https?:\/\//;
export function isWebLink(value: string): boolean {
  if (!LINK.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname !== "";
  } catch {
    return false;
  }
}
// The host name shown as the text of a link, or null when it is not a web address.
export function linkHost(value: string | null): string | null {
  if (!value || !isWebLink(value)) return null;
  return new URL(value).hostname;
}

export type MustDoInput = { title: string; area: Area | null; link: string | null };
export type MustDoParse = { ok: true; value: MustDoInput } | { ok: false; problems: string[] };

export function parseMustDoInput(raw: Record<string, unknown>): MustDoParse {
  const problems: string[] = [];
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (title === "") problems.push("Give the must-do a title.");
  else if (title.length > TITLE_MAX) problems.push(`Keep each must-do to ${TITLE_MAX} characters or fewer.`);

  const areaText = typeof raw.area === "string" ? raw.area.trim() : "";
  let area: Area | null = null;
  if (areaText !== "") {
    if (isArea(areaText)) area = areaText;
    else problems.push("Choose work, fitness, character or lifestyle for the area, or leave it empty.");
  }

  const linkText = typeof raw.link === "string" ? raw.link.trim() : "";
  let link: string | null = null;
  if (linkText !== "") {
    if (linkText.length > LINK_MAX) problems.push(`Keep the link to ${LINK_MAX} characters or fewer.`);
    else if (!isWebLink(linkText)) problems.push("A link has to start with https:// or http://.");
    else link = linkText;
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true, value: { title, area, link } };
}

export type ChallengeInput = {
  name: string;
  length_days: number;
  start_date: string;
  time_zone: string;
  mustDos: MustDoInput[];
};
export type ChallengeParse = { ok: true; value: ChallengeInput } | { ok: false; problems: string[] };

// `raw.mustDos` is a list of rows; rows with nothing typed are skipped. `today` is the day in the
// challenge's zone; `fallbackZone` is used when the browser sent no usable zone.
export function parseChallengeInput(
  raw: { name?: unknown; length?: unknown; start?: unknown; tz?: unknown; mustDos?: Array<Record<string, unknown>> },
  today: string,
  fallbackZone: string,
): ChallengeParse {
  const problems: string[] = [];
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (name === "") problems.push("Give the challenge a name.");
  else if (name.length > NAME_MAX) problems.push(`Keep the name to ${NAME_MAX} characters or fewer.`);

  const lengthText = typeof raw.length === "string" ? raw.length.trim() : String(raw.length ?? "");
  const length = /^\d{1,4}$/.test(lengthText) ? Number(lengthText) : NaN;
  if (!Number.isInteger(length) || length < LENGTH_MIN || length > LENGTH_MAX) problems.push(`Choose a length from ${LENGTH_MIN} to ${LENGTH_MAX} days.`);

  const startText = typeof raw.start === "string" && raw.start.trim() !== "" ? raw.start.trim() : today;
  let start = today;
  if (!isDateString(startText)) problems.push("Choose a real start date.");
  else {
    start = startText;
    if (Number.isInteger(length) && length >= LENGTH_MIN) {
      const late = startDateProblem({ start_date: start, length_days: length, today });
      if (late) problems.push(late);
    }
    if (start > addDays(today, 365)) problems.push("Pick a start date within the next year.");
  }

  const mustDos: MustDoInput[] = [];
  for (const row of raw.mustDos ?? []) {
    const empty = ["title", "area", "link"].every((k) => typeof row[k] !== "string" || (row[k] as string).trim() === "");
    if (empty) continue;
    const parsed = parseMustDoInput(row);
    if (parsed.ok) mustDos.push(parsed.value);
    else problems.push(...parsed.problems.map((p) => (typeof row.title === "string" && row.title.trim() !== "" ? `“${row.title.trim().slice(0, 40)}”: ${p}` : p)));
  }

  // With nothing to tick, no day could ever count, so the day number would never move.
  if (mustDos.length === 0 && problems.length === 0) problems.push("Add at least one must-do.");

  const time_zone = isTimeZone(raw.tz) ? raw.tz : fallbackZone;
  return problems.length > 0 ? { ok: false, problems } : { ok: true, value: { name, length_days: length, start_date: start, time_zone, mustDos } };
}

export type RuleInput = { area: Area; body: string };
export type RuleParse = { ok: true; value: RuleInput } | { ok: false; problems: string[] };

export function parseRuleInput(raw: Record<string, unknown>): RuleParse {
  const problems: string[] = [];
  const area = typeof raw.area === "string" ? raw.area.trim() : "";
  if (!isArea(area)) problems.push("Choose an area for the rule.");
  const body = typeof raw.body === "string" ? raw.body.trim() : "";
  if (body === "") problems.push("Write the rule.");
  else if (body.length > BODY_MAX) problems.push(`Keep a rule to ${BODY_MAX} characters or fewer.`);
  return problems.length > 0 || !isArea(area) ? { ok: false, problems } : { ok: true, value: { area, body } };
}
