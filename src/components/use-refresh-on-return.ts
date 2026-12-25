"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

// Asks the server for the page's data again when its tab is returned to, so a board or calendar
// left open shows what changed elsewhere (spec P56). It waits while a move of this page's own is
// still being saved, because that save redraws the page when it lands.
export function useRefreshOnReturn(busy: boolean) {
  const router = useRouter();
  const saving = useRef(busy);
  useEffect(() => {
    saving.current = busy;
  }, [busy]);
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === "visible" && !saving.current) router.refresh();
    };
    // pageshow covers a page brought back by the browser's Back button.
    const shown = (e: PageTransitionEvent) => {
      if (e.persisted) back();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", shown);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pageshow", shown);
    };
  }, [router]);
}
