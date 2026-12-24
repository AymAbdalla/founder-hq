import { createHash } from "node:crypto";

// Spec P2: a password has at least 10 characters and is checked against a list of passwords
// known from data leaks (Have I Been Pwned's range list).
//
// The check is by partial hash: HQ's server sends only the first 5 characters of the
// password's SHA-1 hash. The list answers with every known ending for that start, and the
// comparison happens here. The password, and its full hash, never leave HQ.
// The sign-in service hashes with bcrypt, which reads at most 72 bytes.
import { PASSWORD_MAX_BYTES, PASSWORD_MIN } from "./password-rules";
export { PASSWORD_MAX_BYTES, PASSWORD_MIN };
const RANGE_URL = "https://api.pwnedpasswords.com/range/";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

// true: known from a leak. false: not on the list. null: the list could not be asked.
export async function isKnownFromLeak(password: string, fetchList: Fetch = fetch, rangeUrl = process.env.HQ_PWNED_RANGE_URL || RANGE_URL): Promise<boolean | null> {
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  const ending = hash.slice(5);
  try {
    const response = await fetchList(`${rangeUrl}${hash.slice(0, 5)}`, {
      // Padding makes every answer about the same size, so its length says nothing.
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    for (const line of (await response.text()).split("\n")) {
      const [candidate, count] = line.trim().split(":");
      if (candidate?.toUpperCase() === ending) return Number(count) > 0;
    }
    return false;
  } catch {
    return null;
  }
}

// Returns null when the password can be used, or the words to show.
// If the list can't be reached the password is accepted: a third party being down must not
// lock people out. The caller logs that case.
export async function checkPassword(raw: unknown, fetchList: Fetch = fetch, onUnchecked: () => void = () => {}): Promise<string | null> {
  if (typeof raw !== "string" || [...raw].length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (Buffer.byteLength(raw, "utf8") > PASSWORD_MAX_BYTES) return `That password is too long. Keep it under ${PASSWORD_MAX_BYTES} bytes (about 72 plain letters).`;
  const leaked = await isKnownFromLeak(raw, fetchList);
  if (leaked === null) onUnchecked();
  if (leaked) return "That password has appeared in a data leak, so it isn't safe to use. Choose a different one.";
  return null;
}
