"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { NARROW_COOKIE, NARROW_QUERY } from "@/lib/calendar";

// Tells the server whether the screen is phone-width, through a plain cookie (1 narrow, 0 wide),
// so the calendar can open on 3 days on a phone and a week on a computer. Stored on load and
// whenever the width crosses the line; the page redraws once if the stored value changed.
function read(): string | undefined {
  return document.cookie.split("; ").find((c) => c.startsWith(`${NARROW_COOKIE}=`))?.slice(NARROW_COOKIE.length + 1);
}

export function ViewportSync() {
  const router = useRouter();
  useEffect(() => {
    const query = window.matchMedia(NARROW_QUERY);
    function sync() {
      const value = query.matches ? "1" : "0";
      if (read() === value) return;
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${NARROW_COOKIE}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
      router.refresh();
    }
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [router]);
  return null;
}
