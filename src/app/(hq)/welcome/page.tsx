import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { requireSignedIn } from "@/components/signed-in";
import { listProjects } from "@/lib/projects/data";

export const metadata = { title: "Welcome · Founder HQ" };

// First run, after the project is named (spec P3): two optional steps, both skippable.
export default async function WelcomePage() {
  await connection();
  await requireSignedIn();
  const projects = await listProjects();
  const newest = projects.ok ? [...projects.value].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] : undefined;
  if (!newest) redirect("/");
  return (
    <AppFrame current="/">
      <div className="page-head">
        <h1>{newest.name} is ready</h1>
      </div>
      <p className="lede">Two optional steps. Both can wait; you&apos;ll find them in Settings.</p>
      <h2 id="optional-steps">Optional next steps</h2>
      <ul className="next-cards" aria-labelledby="optional-steps">
        <li>
          <AppLink href="/settings/github">Connect GitHub</AppLink>
          <span>Tick an item by itself when its pull request merges.</span>
        </li>
        <li>
          <AppLink href="/settings/agents">Connect an agent</AppLink>
          <span>Let an AI tool you already use read your items and add to them, at the level you choose.</span>
        </li>
      </ul>
      <p>
        <AppLink className="btn" href="/">Skip to Today</AppLink>
      </p>
    </AppFrame>
  );
}
