"use client";

// A client component on purpose. Drawn on the server alone, the 112 pictures arrive in pieces,
// and a piece that begins inside a picture is wrapped by the framework in a hidden holder that
// uses an inline style, which the content policy refuses. As a client component each picture
// is passed as one small reference and drawn whole, on the server and again in the browser.
import { ART_A } from "./art-a";
import { ART_B } from "./art-b";
import { ART_C } from "./art-c";
import { ART_D } from "./art-d";

// Every achievement's own picture, by achievement id. Each is plain SVG shapes in a 64 by 64 box.
export const BADGE_ART: Record<string, React.ReactNode> = { ...ART_A, ...ART_B, ...ART_C, ...ART_D };

// One badge picture: a soft disc in the family's color with the achievement's drawing on it.
// Decorative: the badge's title and whether it is earned are always written beside it.
export function BadgeArt({ id, tint }: { id: string; tint: string }) {
  return (
    <svg className="badge-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="30" fill={tint} />
      <circle cx="32" cy="32" r="29.25" fill="none" stroke="#000000" strokeOpacity="0.12" strokeWidth="1.5" />
      {BADGE_ART[id] ?? <circle cx="32" cy="32" r="6" fill="#8a8f98" />}
    </svg>
  );
}
