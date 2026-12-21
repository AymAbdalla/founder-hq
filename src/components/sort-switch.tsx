"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { SORT_COOKIE, type Sort } from "@/lib/items/views";

const CHOICES: { sort: Sort; label: string }[] = [
  { sort: "priority", label: "Priority" },
  { sort: "date", label: "Date" },
];

function saveChoice(sort: Sort) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SORT_COOKIE}=${sort}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

// Puts every list in priority order or date order (spec P52). The choice lives in a plain
// cookie on this device, like the theme; the page then redraws from the server.
export function SortSwitch({ sort }: { sort: Sort }) {
  const router = useRouter();
  const [chosen, setChosen] = useOptimistic(sort);
  const [, startTransition] = useTransition();

  function choose(next: Sort) {
    saveChoice(next);
    startTransition(() => {
      setChosen(next);
      router.refresh();
    });
  }

  return (
    <div className="order" role="group" aria-label="Order">
      <span aria-hidden="true">Order</span>
      {CHOICES.map((c) => (
        <button key={c.sort} type="button" aria-pressed={c.sort === chosen} onClick={() => choose(c.sort)}>
          {c.label}
        </button>
      ))}
    </div>
  );
}
