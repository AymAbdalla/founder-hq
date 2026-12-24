// What the sign-in service says about a sign-in: still open ("in"), ended or absent ("out"), or
// it could not say ("unavailable": it failed, could not be reached, or took too long).
// "unavailable" must never be treated as signed out, and never as signed in.
export type SignInState = "in" | "out" | "unavailable";
type Answer = { data: { user: unknown }; error: { status?: number; name?: string } | null };

// How long a page waits for the sign-in service before saying it is unavailable.
export const SIGN_IN_CHECK_MS = 4000;

export async function signInStateFrom(check: PromiseLike<Answer>, limitMs = SIGN_IN_CHECK_MS): Promise<SignInState> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((resolve) => {
    timer = setTimeout(() => resolve("late"), limitMs);
  });
  try {
    const result = await Promise.race([check, late]);
    if (result === "late") return "unavailable";
    if (!result.error) return result.data.user ? "in" : "out";
    const status = result.error.status ?? 0;
    // 429 is the service asking for fewer calls, not an answer about this sign-in.
    return status >= 400 && status < 500 && status !== 429 ? "out" : "unavailable";
  } catch {
    return "unavailable";
  } finally {
    clearTimeout(timer);
  }
}
