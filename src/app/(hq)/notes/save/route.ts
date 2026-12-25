import { NextResponse, type NextRequest } from "next/server";
import { savePadNote, type PadNoteInput } from "@/lib/notes/save";

// Where a closing page sends its last words. A page that is reloading, closing or moving to
// another address cancels an ordinary save, so the pad sends this one as a request the browser
// finishes on its own (fetch with keepalive). It runs as the signed-in user, like the pad's
// own save, and src/proxy.ts has already refused any request that did not come from HQ.
const LIMIT = 64 * 1024;

export async function POST(request: NextRequest) {
  const text = await request.text();
  if (text.length > LIMIT) return NextResponse.json({ ok: false, message: "That note is too long to save this way." }, { status: 413 });
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    input = null;
  }
  if (typeof input !== "object" || input === null) return NextResponse.json({ ok: false, message: "Couldn't save the note. Try again." }, { status: 400 });
  return NextResponse.json(await savePadNote(input as PadNoteInput));
}
