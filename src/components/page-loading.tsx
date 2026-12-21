"use client";

import { usePathname } from "next/navigation";
import { VIEWS } from "./frame-nav";

// The tapped tab's own title and a few grey rows. The title comes from the address, so one
// loading screen serves every page; pages that aren't tabs show the rows without a title.
export function PageLoading() {
  const path = usePathname();
  const view = VIEWS.find((v) => v.href === path);
  return (
    <>
      <div className="page-head">{view && <h1>{view.label}</h1>}</div>
      <p role="status" className="sr-only">
        Loading
      </p>
      <div className="ghost" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <span key={n} />
        ))}
      </div>
    </>
  );
}
