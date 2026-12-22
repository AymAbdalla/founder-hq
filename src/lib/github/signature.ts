// Plan slice 30, as security rule S9: checks GitHub's signature over the raw message.
// GitHub sends `X-Hub-Signature-256: sha256=<hex>`, an HMAC-SHA256 of the exact bytes it
// sent, made with the secret of the webhook. The comparison takes the same time whatever
// the answer, and every odd input is simply "no" (it never throws).
import { createHmac, timingSafeEqual } from "node:crypto";

const HEADER = /^sha256=([0-9a-f]{64})$/;

export function verifySignature(secret: string, rawBody: Uint8Array, header: string | null): boolean {
  if (!secret || !header) return false;
  const match = HEADER.exec(header);
  if (!match) return false;
  const given = Buffer.from(match[1], "hex");
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
}
