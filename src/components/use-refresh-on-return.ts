"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

// True once a page using this has been shown since the document loaded.
let shownBefore = false;

// Whether the server has only just drawn this exact page: the first showing after a full load
// of this address. Anything later may be a copy the app remembered (HQ keeps a page for 30
// seconds, and the browser's Back always uses the copy).
function justLoaded() {
  if (shownBefore) return false;
  const loaded = performance.getEntriesByType("navigation")[0]?.name;
  return loaded === window.location.href;
}

// Asks the server for the page's data again whenever the page is opened or returned to, so a
// board or calendar shows what changed elsewhere (spec P56): when it is shown through a link or
// the Back button, and when its tab becomes visible again. It waits while a move of this page's
// own is still being saved, because that save redraws the page when it lands.
export function useRefreshOnReturn(busy: boolean) {
  const router = useRouter();
  useEffect(() => {
    const fresh = justLoaded();
    shownBefore = true;
    if (!fresh) router.refresh();
  }, [router]);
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
