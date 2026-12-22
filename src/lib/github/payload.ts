// Plan slice 30: reads the few fields of a GitHub delivery that HQ needs. Everything from
// GitHub is untrusted text: it is shortened, stripped of control characters, and only ever
// shown as plain text.
import { BODY_LIMIT, TITLE_LIMIT } from "./match";

export const MAX_BODY_BYTES = 1_000_000;

// Control characters (a NUL would make the database refuse the row) become spaces; lone
// surrogate halves, which JSON cannot carry safely, are replaced.
export function plainText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.toWellFormed().replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").slice(0, max);
}

export type Delivery = {
  action: string | null;
  repository: string | null;
  number: number | null;
  title: string;
  body: string;
  merged: boolean;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function readDelivery(payload: unknown): Delivery {
  const root = isRecord(payload) ? payload : {};
  const pr = isRecord(root.pull_request) ? root.pull_request : {};
  const repo = isRecord(root.repository) ? root.repository : {};
  const number = typeof pr.number === "number" && Number.isSafeInteger(pr.number) && pr.number > 0 ? pr.number : null;
  return {
    action: typeof root.action === "string" ? plainText(root.action, 50) : null,
    repository: typeof repo.full_name === "string" ? plainText(repo.full_name, 140) : null,
    number,
    title: plainText(pr.title, TITLE_LIMIT),
    body: plainText(pr.body, BODY_LIMIT),
    // Only a real `true` counts: "true", 1 or an object do not.
    merged: root.action === "closed" && pr.merged === true,
  };
}
