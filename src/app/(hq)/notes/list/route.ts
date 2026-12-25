import { NextResponse } from "next/server";
import { listNotes } from "@/lib/notes/data";

// The signed-in person's notes as they are now. The scratch pad asks for this when a page has
// just loaded or a tab is looked at again. It is a plain request and not a server action,
// because server actions wait in line one after another, and this must never hold up
// something the person has just pressed.
export async function GET() {
  const notes = await listNotes();
  const body = notes.ok ? { ok: true, notes: notes.value } : { ok: false };
  return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
}
