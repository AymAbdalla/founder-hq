import { createHash } from "node:crypto";
import { normalizeText } from "./plan";

// What stops a second import adding the same line again: a hash of where the line goes (a project
// id, or the word `inbox`) and its text. The database keeps one item per key per account.
export function importKey(target: string, fullText: string): string {
  return createHash("sha256").update(`${target}\n${normalizeText(fullText)}`).digest("hex");
}
