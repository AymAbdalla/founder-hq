import { cookies } from "next/headers";
import { connection } from "next/server";
import { Appearance } from "@/components/appearance";
import { MODE_COOKIE, SCHEME_COOKIE, modeFrom, schemeFrom } from "@/lib/appearance";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { requireSignedIn } from "@/components/signed-in";

export const metadata = { title: "Settings · Founder HQ" };

// Where the account's connections and tools are set up, and how HQ looks on this device.
export default async function SettingsPage() {
  // Render per request so each page gets its own CSP nonce (security rule S1).
  await connection();
  await requireSignedIn();
  const jar = await cookies();
  return (
    <AppFrame current="/settings">
      <div className="page-head">
        <h1>Settings</h1>
      </div>
      <ul className="settings-list">
        <li>
          <AppLink href="/settings/sign-in">Sign-in methods</AppLink>
          <span>The ways you sign in: add a password or another provider.</span>
        </li>
        <li>
          <AppLink href="/settings/agents">Agents</AppLink>
          <span>Let an AI tool such as Claude read and add to your tasks.</span>
        </li>
        <li>
          <AppLink href="/import">Import a plan</AppLink>
          <span>Turn the unticked checkboxes of a plan or spec file into items.</span>
        </li>
        <li>
          <AppLink href="/settings/github">GitHub pull requests</AppLink>
          <span>Tick an item by itself when its pull request merges.</span>
        </li>
        <li>
          <AppLink href="/notifications">Notifications</AppLink>
          <span>Phone and computer notifications for reminders.</span>
        </li>
      </ul>
      <Appearance scheme={schemeFrom(jar.get(SCHEME_COOKIE)?.value)} mode={modeFrom(jar.get(MODE_COOKIE)?.value)} />
    </AppFrame>
  );
}
