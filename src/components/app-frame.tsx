import { signOut } from "@/app/actions";
import { isDemoAccount } from "@/lib/demo/account";
import { listProjects } from "@/lib/projects/data";
import { DemoBanner } from "./demo-banner";
import { FrameMark, FrameMarkProvider, NavLinks, NotificationsLink, RailProjects, SettingsLink } from "./frame-nav";
import { Brand } from "./icons";
import { QuickNote } from "./note-box";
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
// Computer: green-black side rail. Phone (760px and under): top bar and bottom tabs instead.
// CSS shows one set and hides the other. The rail also lists the account's active projects
// (archived ones leave it, spec P7).
export async function Frame({ children }: { children: React.ReactNode }) {
  const active = await listProjects("active");
  const projects = active.ok ? active.value.map((p) => ({ id: p.id, name: p.name, color: p.color })) : [];
  const demo = await isDemoAccount();
  return (
    <FrameMarkProvider>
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
        <QuickNote />
        <TimeZoneSync />
        <ViewportSync />
      </div>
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
