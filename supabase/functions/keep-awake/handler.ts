// Requests HQ's public sign-in page, so the hosted copy near eastern visitors stays awake
// (plan slice 24). The database's scheduler calls this function in Virginia; the request it
// makes then enters the host on the same side as those visitors, which a request from the
// database's own region does not. Web-standard code only, so tests can run it outside Deno.
export type Settings = { secret: string | undefined; site: string | undefined };

const SHORTEST_SECRET = 32;
const TIME_LIMIT_MS = 8000;

function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function digest(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

// Compares every byte, so the time taken says nothing about how much of a guess was right.
async function sameSecret(given: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export async function keepAwake(request: Request, { secret, site }: Settings): Promise<Response> {
  if (request.method !== "POST") return reply(405, { error: "Use POST." });
  if (!secret || secret.length < SHORTEST_SECRET || !(await sameSecret(request.headers.get("authorization") ?? "", `Bearer ${secret}`))) {
    return reply(401, { error: "Not allowed." });
  }
  try {
    // The address is this function's own setting. Nothing in the request can change it.
    const answer = await fetch(new URL("/sign-in", site), { redirect: "manual", signal: AbortSignal.timeout(TIME_LIMIT_MS) });
    await answer.arrayBuffer();
    // The route names the host's regions the request went through, for checking it from outside.
    return reply(200, { status: answer.status, route: answer.headers.get("x-vercel-id") });
  } catch {
    return reply(502, { error: "The site could not be reached." });
  }
}
