import { cookies } from "next/headers";
import { signOut } from "@/app/actions";
import { accountId } from "@/lib/account-id";
import { isDemoAccount } from "@/lib/demo/account";
import { listNotes } from "@/lib/notes/data";
import { listProjects } from "@/lib/projects/data";
import { currentTimeZone } from "@/lib/time-zone";
import { todayIn } from "@/lib/dates";
import { DemoBanner } from "./demo-banner";
import { FocusLayer, FocusOpener, FocusProvider } from "./focus-timer";
import { FrameMark, FrameMarkProvider, NavLinks, NotificationsLink, RailProjects, SettingsLink } from "./frame-nav";
import { Brand } from "./icons";
import { PadColumn, PadProvider } from "./pad";
import { ThemeSwitch } from "./theme-switch";
import { TimeZoneSync } from "./time-zone-sync";
import { ViewportSync } from "./viewport-sync";

function SignOut() {
  return (
    <form action={signOut}>
      <button type="submit" className="text-btn">Sign out</button>
    </form>
  );
}

// The frame for signed-in pages, drawn once by the signed-in layout and kept between pages.
// Computer: navy side rail with the focus timer's tile, and the scratch pad as a column on the
// right. Phone (760px and under): top bar and bottom tabs instead, with a Note button that
// opens the pad and a Focus button that opens the timer.
// CSS shows one set and hides the other. The rail also lists the account's active projects
// (archived ones leave it, spec P7).
export async function Frame({ children }: { children: React.ReactNode }) {
  const active = await listProjects("active");
  const projects = active.ok ? active.value.map((p) => ({ id: p.id, name: p.name, color: p.color })) : [];
  const demo = await isDemoAccount();
  // The scratch pad is part of the frame: its notes, and whether it was left open or folded.
  const [notes, zone, jar, account] = await Promise.all([listNotes(), currentTimeZone(), cookies(), accountId()]);
  return (
    <FrameMarkProvider>
     <PadProvider notes={notes.ok ? notes.value : []} projects={projects} zone={zone} today={todayIn(zone)} startOpen={jar.get("hq-pad")?.value !== "folded"}>
     <FocusProvider account={account}>
      <div className="app">
        <a className="skip" href="#main">
          Skip to main content
        </a>
        <aside className="rail">
          <Brand />
          <nav className="nav" aria-label="Main">
            <NavLinks />
          </nav>
          <RailProjects projects={projects} />
          <FocusOpener place="rail" />
          <div className="rail-foot">
            <div className="foot-actions">
              <NotificationsLink />
              <SettingsLink />
              <ThemeSwitch />
              <SignOut />
            </div>
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <Brand />
            <div className="foot-actions">
              <NotificationsLink />
              <SettingsLink />
              <ThemeSwitch />
              <SignOut />
            </div>
          </header>
          <main className="page" id="main" tabIndex={-1}>
            {demo && <DemoBanner />}
            {children}
          </main>
        </div>
        <nav className="tabbar" aria-label="Main">
          <NavLinks place="tabs" />
        </nav>
        <FocusLayer />
        <PadColumn />
        <TimeZoneSync />
        <ViewportSync />
      </div>
     </FocusProvider>
     </PadProvider>
    </FrameMarkProvider>
  );
}

// A signed-in page's content. The frame around it comes from the layout; this only tells the
// frame which tab and project the page belongs to, for pages the address alone can't place.
export function AppFrame({ current, project, children }: { current: string; project?: string; children: React.ReactNode }) {
  return (
    <>
      <FrameMark current={current} project={project} />
      {children}
    </>
  );
}
