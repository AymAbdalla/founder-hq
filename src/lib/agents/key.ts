import { createHash } from "node:crypto";

// A connection key: `hq_` and 64 hex characters (256 random bits), made by the database. HQ
// keeps only its SHA-256 hash. The prefix lets secret scanners spot one pasted somewhere public.
export const KEY_SHAPE = /^hq_[0-9a-f]{64}$/;

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

// The key from an Authorization header, or null when it is missing or not shaped like one.
export function keyFromHeader(header: string | null): string | null {
  const match = /^Bearer ([^\s]+)$/.exec(header ?? "");
  return match && KEY_SHAPE.test(match[1]) ? match[1] : null;
}

// Where a request came from, as a hash, for slowing repeated wrong keys. Never stored plain.
export function fromHash(headers: Headers): string {
  const first = (headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  return createHash("sha256").update(first || headers.get("x-real-ip") || "unknown").digest("hex");
}
