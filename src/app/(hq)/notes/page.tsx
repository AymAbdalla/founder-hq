import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { PadWide } from "@/components/pad";
import { requireSignedIn } from "@/components/signed-in";

export const metadata = { title: "Scratch pad · Founder HQ" };

// The scratch pad (spec P74) at full width: the same pad that sits beside every other page,
// with the list and the open note side by side. The frame's own copy steps aside here.
export default async function NotesPage() {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  return (
    <AppFrame current="/notes">
      <div className="page-head">
        <h1>Scratch pad</h1>
      </div>
      <p className="notes-lede">Notes, ideas and things for later. They are not tasks until you say so.</p>
      <PadWide />
    </AppFrame>
  );
}
