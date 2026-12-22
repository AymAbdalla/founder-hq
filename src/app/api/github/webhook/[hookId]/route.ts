import { NextResponse, type NextRequest } from "next/server";
import { logEvent } from "@/lib/log";
import { findRefs, matchPullRequest, normalizeTitle, type MatchResult } from "@/lib/github/match";
import { MAX_BODY_BYTES, plainText, readDelivery } from "@/lib/github/payload";
import { verifySignature } from "@/lib/github/signature";
import { githubHookForDelivery, githubMatchCandidates, recordGithubDelivery, type GithubDelivery } from "@/lib/supabase/admin";

// Plan slice 30, security rule S9. GitHub calls this when a pull request changes. It uses no
// cookies and no sign-in: the signature, made with the secret of this one webhook, is the proof.
// Every check fails closed, in this order: the id is a real webhook, the size is small, the
// signature matches the raw bytes, the delivery id is new, then the JSON is read.
const PATH = "/api/github/webhook/[hookId]";
const HOOK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DELIVERY_ID = /^[\x21-\x7e]{1,100}$/;

function reply(status: number, body: Record<string, string | number | boolean>, outcome: string): NextResponse {
  logEvent("github_webhook", { method: "POST", path: PATH, status, outcome });
  return NextResponse.json(body, { status });
}

// Reads at most MAX_BODY_BYTES; returns null when the sender goes over.
async function readCapped(request: NextRequest): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function POST(request: NextRequest, context: { params: Promise<{ hookId: string }> }) {
  const { hookId } = await context.params;
  if (!HOOK_ID.test(hookId)) return reply(404, { error: "Not found." }, "unknown_hook");

  try {
    const found = await githubHookForDelivery(hookId);
    if (found.failed) return reply(500, { error: "Could not check this webhook." }, "lookup_failed");
    if (!found.hook) return reply(404, { error: "Not found." }, "unknown_hook");
    const { accountId, secret } = found.hook;

    const declared = Number(request.headers.get("content-length") ?? "0");
    if (declared > MAX_BODY_BYTES) return reply(413, { error: "Too large." }, "too_large");
    const raw = await readCapped(request);
    if (raw === null) return reply(413, { error: "Too large." }, "too_large");

    if (!verifySignature(secret, raw, request.headers.get("x-hub-signature-256"))) {
      return reply(401, { error: "Bad signature." }, "bad_signature");
    }

    const deliveryId = request.headers.get("x-github-delivery") ?? "";
    if (!DELIVERY_ID.test(deliveryId)) return reply(400, { error: "Missing delivery id." }, "bad_delivery_id");

    let payload: unknown;
    try {
      payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
    } catch {
      return reply(400, { error: "Not valid JSON." }, "bad_json");
    }

    const event = plainText(request.headers.get("x-github-event") ?? "", 50) || "unknown";
    const pr = readDelivery(payload);
    const base: GithubDelivery = {
      deliveryId,
      event,
      action: pr.action,
      repository: pr.repository,
      number: pr.number,
      title: pr.title === "" ? null : pr.title,
      outcome: "ignored",
      itemIds: [],
    };

    let result: MatchResult | null = null;
    if (event === "pull_request" && pr.merged) {
      const refs = findRefs(`${pr.title}\n${pr.body}`);
      const candidates = await githubMatchCandidates(accountId, refs, refs.length > 0 ? "" : normalizeTitle(pr.title));
      result = matchPullRequest({ title: pr.title, body: pr.body }, candidates);
    }

    const stored = await recordGithubDelivery(accountId, hookId, {
      ...base,
      outcome: result ? result.outcome : "ignored",
      itemIds: result ? result.itemIds : [],
    });
    if (stored === "duplicate") return reply(200, { ok: true, note: "duplicate" }, "duplicate");
    return reply(200, { ok: true }, stored);
  } catch {
    return reply(500, { error: "Could not handle this delivery." }, "failed");
  }
}
