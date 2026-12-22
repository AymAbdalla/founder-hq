import { AppLink } from "./app-link";

// Three ways to look at the same items: the Today list, the board and the calendar. Shown at
// the top of each of the three, so a phone (whose five tabs stay as they are) can reach them.
const CHOICES = [
  { view: "list", href: "/", label: "List" },
  { view: "board", href: "/board", label: "Board" },
  { view: "calendar", href: "/calendar", label: "Calendar" },
] as const;
export type ViewChoice = (typeof CHOICES)[number]["view"];

export function ViewSwitch({ current }: { current: ViewChoice }) {
  return (
    <nav className="view-switch" aria-label="View">
      {CHOICES.map((c) => (
        <AppLink key={c.view} href={c.href} prefetch="auto" aria-current={c.view === current ? "page" : undefined}>
          {c.label}
        </AppLink>
      ))}
    </nav>
  );
}
