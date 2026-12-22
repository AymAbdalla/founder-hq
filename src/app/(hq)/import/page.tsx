import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { ImportForm } from "@/components/import-form";
import { pickerProjects } from "@/components/items";
import { requireSignedIn } from "@/components/signed-in";

export const metadata = { title: "Import a plan · Founder HQ" };

// Plan slice 29: turn the unticked checkboxes of a plan or spec file into items.
export default async function ImportPage() {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const projects = await pickerProjects();
  return (
    <AppFrame current="/import">
      <div className="page-head">
        <h1>Import a plan</h1>
        <span className="head-note">
          <AppLink href="/settings">Back to Settings</AppLink>
        </span>
      </div>
      <p className="lede">
        Paste a plan or spec written in Markdown, or choose its file. Every unticked checkbox line becomes an item. Ticked lines are skipped, and a line you
        imported before is never added twice.
      </p>
      <p className="lede">A checkbox line looks like this:</p>
      <pre className="import-example">
        <code>{"## Launch\n- [ ] Write the first draft\n- [x] Pick a name (ticked, so skipped)"}</code>
      </pre>
      <ImportForm projects={projects} />
    </AppFrame>
  );
}
