"use client";

import Link, { useLinkStatus } from "next/link";

// An empty marker inside a link that says "this link's page is loading". CSS uses it to run
// the thin bar at the top and to mark a tapped tab at once (globals.css, "While a tapped link loads").
function LinkPending() {
  const { pending } = useLinkStatus();
  return <span className="link-pending" data-pending={pending ? "" : undefined} aria-hidden="true" />;
}

// A link inside signed-in HQ. Same as Next's Link, plus instant feedback while the next page loads.
// Links are not loaded ahead unless asked (`prefetch="auto"`, used by the main tabs): a long
// list would otherwise ask the server about every item on screen.
export function AppLink({ children, prefetch = false, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link prefetch={prefetch} {...props}>
      {children}
      <LinkPending />
    </Link>
  );
}
