// Plan slice 30: decides which items a merged pull request ticks. A pure function: it reads
// nothing and changes nothing, so every rule here is covered by tests/unit/github-match.test.ts.
//
// "Tick only on a clear match" means exactly one of:
// - the title or description names items by reference (HQ-12): every open one named is ticked;
// - there is no reference at all, and the title equals the title of exactly one open item.
// Anything else ticks nothing.
import { REF_PREFIX } from "@/lib/items/input";

export const TITLE_LIMIT = 300;
export const BODY_LIMIT = 20_000;
export const MAX_REFS = 20;

export type Candidate = { id: string; refNumber: number; title: string; done: boolean; archived: boolean };
export type MatchOutcome = "ticked" | "already_done" | "no_match" | "ambiguous";
export type MatchResult = { outcome: MatchOutcome; itemIds: string[] };

// HQ-<number>: not inside a longer word, number or key (XHQ-12, HQ-12a, ABC-HQ-12, HQ-12-3,
// HQ-1.5 and HQ-012 are all refused). A full stop that ends a sentence is fine.
const REFERENCE = new RegExp(`(?<![A-Za-z0-9_-])${REF_PREFIX}([1-9][0-9]{0,8})(?![A-Za-z0-9_]|[-.][A-Za-z0-9_])`, "gi");

export function findRefs(text: string): number[] {
  const found: number[] = [];
  for (const match of text.matchAll(REFERENCE)) {
    const n = Number(match[1]);
    if (!found.includes(n)) found.push(n);
    if (found.length === MAX_REFS) break;
  }
  return found;
}

// Same notion of "equal" as the database function that fetches the candidates: lower case,
// runs of plain whitespace made into one space, trimmed. A prefix such as "feat: " is NOT removed.
export function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[ \t\r\n\f\v]+/g, " ").replace(/^ | $/g, "");
}

const none = (outcome: MatchOutcome): MatchResult => ({ outcome, itemIds: [] });

export function matchPullRequest(pr: { title: string; body: string }, items: readonly Candidate[]): MatchResult {
  const title = pr.title.slice(0, TITLE_LIMIT);
  const body = pr.body.slice(0, BODY_LIMIT);
  const usable = items.filter((i) => !i.archived);

  const refs = findRefs(`${title}\n${body}`);
  if (refs.length > 0) {
    const named = refs.flatMap((n) => usable.filter((i) => i.refNumber === n));
    const open = named.filter((i) => !i.done);
    if (open.length > 0) return { outcome: "ticked", itemIds: open.map((i) => i.id) };
    return none(named.length > 0 ? "already_done" : "no_match");
  }

  const wanted = normalizeTitle(title);
  if (wanted === "") return none("no_match");
  const same = usable.filter((i) => !i.done && normalizeTitle(i.title) === wanted);
  if (same.length === 1) return { outcome: "ticked", itemIds: [same[0].id] };
  return none(same.length > 1 ? "ambiguous" : "no_match");
}
