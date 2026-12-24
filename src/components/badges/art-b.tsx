// Badge pictures for the families: ontime, busyday, ideas, features. Each is a fragment of plain
// SVG shapes in a 64 by 64 box with fixed hex colors.
export const ART_B: Record<string, React.ReactNode> = {
  // "a stopwatch"
  "ontime-1": (
    <>
      <rect x="28" y="11" width="8" height="5" rx="1.5" fill="#6b7280" />
      <line x1="44" y1="19" x2="48" y2="23" stroke="#6b7280" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="34" r="17" fill="#ffffff" stroke="#4b5563" strokeWidth="3" />
      <path d="M32 34V23" stroke="#e5484d" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="34" r="2" fill="#e5484d" />
      <circle cx="26" cy="40" r="1.5" fill="#2b2b2b" />
      <circle cx="38" cy="40" r="1.5" fill="#2b2b2b" />
      <path d="M29.500 43.500c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </>
  ),
  // "an alarm clock"
  "ontime-3": (
    <>
      <circle cx="20" cy="19" r="6" fill="#f2b84b" stroke="#c98a1a" strokeWidth="1.5" />
      <circle cx="44" cy="19" r="6" fill="#f2b84b" stroke="#c98a1a" strokeWidth="1.5" />
      <path d="M22 48l-4 5M42 48l4 5" stroke="#8a4a2a" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="34" r="16" fill="#ef6b4a" stroke="#c4472a" strokeWidth="2" />
      <circle cx="32" cy="34" r="12" fill="#ffffff" />
      <path d="M32 34V26M32 34l5 3" stroke="#2b2b2b" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="34" r="1.800" fill="#2b2b2b" />
      <path d="M32 21v2M32 45v2M19 34h2M43 34h2" stroke="#9aa0ab" strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </>
  ),
  // "an hourglass"
  "ontime-5": (
    <>
      <path d="M20 16h24c0 8-6 12-10 16 4 4 10 8 10 16H20c0-8 6-12 10-16-4-4-10-8-10-16z" fill="#cfeefc" stroke="#5aa9c9" strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 17h16c-1 4-4 7-8 10-4-3-7-6-8-10z" fill="#f2b84b" />
      <path d="M32 33v8" stroke="#f2b84b" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d="M23 47c1-4 5-7 9-9 4 2 8 5 9 9z" fill="#f2b84b" />
      <rect x="16" y="12" width="32" height="5" rx="2.500" fill="#b7794a" />
      <rect x="16" y="47" width="32" height="5" rx="2.500" fill="#b7794a" />
      <circle cx="29" cy="44" r="1.200" fill="#2b2b2b" />
      <circle cx="35" cy="44" r="1.200" fill="#2b2b2b" />
    </>
  ),
  // "a wall clock"
  "ontime-10": (
    <>
      <circle cx="32" cy="32" r="19" fill="#ffffff" stroke="#9a6a3f" strokeWidth="4" />
      <path d="M32 17v3M32 44v3M17 32h3M44 32h3" stroke="#2b2b2b" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M32 32l-6-7" stroke="#2b2b2b" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <path d="M32 32l8 3" stroke="#e5484d" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="32" r="2" fill="#2b2b2b" />
      <path d="M28.500 40c1.500 1.500 5.500 1.500 7 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a calendar page"
  "ontime-20": (
    <>
      <rect x="15" y="16" width="34" height="34" rx="5" fill="#ffffff" stroke="#8a93a6" strokeWidth="2" />
      <path d="M15 21a5 5 0 0 1 5-5h24a5 5 0 0 1 5 5v6H15z" fill="#ef6b4a" />
      <circle cx="24" cy="15" r="2.500" fill="#6b7280" />
      <circle cx="40" cy="15" r="2.500" fill="#6b7280" />
      <rect x="21" y="32" width="6" height="5" rx="1.500" fill="#cfd5e0" />
      <rect x="29" y="32" width="6" height="5" rx="1.500" fill="#cfd5e0" />
      <rect x="37" y="32" width="6" height="5" rx="1.500" fill="#7bc47f" />
      <rect x="21" y="40" width="6" height="5" rx="1.500" fill="#cfd5e0" />
      <path d="M29.500 41.500l2 2 4-4" stroke="#2f9e5a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  // "a sundial"
  "ontime-35": (
    <>
      <circle cx="17" cy="18" r="4" fill="#f6c344" />
      <path d="M17 11v2M10 18h2M12 13l1.500 1.500M22 13l-1.500 1.500" stroke="#f6c344" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <path d="M24 44h16l3 8H21z" fill="#a89a82" />
      <ellipse cx="32" cy="42" rx="20" ry="8" fill="#d9c7a3" stroke="#a8946a" strokeWidth="2" />
      <ellipse cx="32" cy="42" rx="14" ry="5" fill="none" stroke="#a8946a" strokeWidth="1.200" />
      <polygon points="32,42 32,22 44,40" fill="#c4472a" />
      <polygon points="32,42 44,40 46,45" fill="#8f7d5a" />
      <path d="M22 41v2M28 46v1.500M40 46v1.500" stroke="#7a6a48" strokeWidth="1.500" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a pocket watch"
  "ontime-50": (
    <>
      <circle cx="32" cy="14" r="4" fill="none" stroke="#c98a1a" strokeWidth="2.500" />
      <rect x="29" y="16" width="6" height="5" rx="1.500" fill="#c98a1a" />
      <circle cx="32" cy="36" r="16" fill="#f2b84b" stroke="#c98a1a" strokeWidth="2.500" />
      <circle cx="32" cy="36" r="11.500" fill="#fffbe8" stroke="#c98a1a" strokeWidth="1.200" />
      <path d="M32 36v-7M32 36l5 3" stroke="#2b2b2b" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="36" r="1.500" fill="#2b2b2b" />
      <path d="M32 26v2M32 44v2M22 36h2M40 36h2" stroke="#8a6a2a" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <path d="M20 22c-8 2-9 14-4 20" stroke="#c98a1a" strokeWidth="1.500" strokeLinecap="round" strokeDasharray="2 2.500" fill="none" />
    </>
  ),
  // "a clock tower"
  "ontime-100": (
    <>
      <polygon points="21,25 32,10 43,25" fill="#d9534f" stroke="#a83a37" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M32 10V7" stroke="#a83a37" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <rect x="23" y="25" width="18" height="27" rx="1" fill="#d9a56f" stroke="#a9753f" strokeWidth="1.500" />
      <circle cx="32" cy="33" r="7" fill="#ffffff" stroke="#8a5a3c" strokeWidth="2" />
      <path d="M32 33v-4M32 33l3 1.500" stroke="#2b2b2b" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <path d="M28 52v-6a4 4 0 0 1 8 0v6z" fill="#8a5a3c" />
      <path d="M28 44h0M36 44h0" stroke="#a9753f" strokeWidth="1" fill="none" />
      <rect x="21" y="25" width="22" height="3" rx="1" fill="#a9753f" />
    </>
  ),

  // "a bee"
  "busyday-2": (
    <>
      <ellipse cx="27" cy="23" rx="5" ry="8" fill="#d6effa" stroke="#6ab0d4" strokeWidth="1.500" />
      <ellipse cx="38" cy="23" rx="5" ry="8" fill="#d6effa" stroke="#6ab0d4" strokeWidth="1.500" />
      <ellipse cx="32" cy="35" rx="16" ry="12" fill="#f6c344" stroke="#d99a1a" strokeWidth="1.500" />
      <path d="M35 24v22M42 27v16" stroke="#3b3b3b" strokeWidth="4" fill="none" />
      <polygon points="48,35 54,35 48,38" fill="#3b3b3b" />
      <path d="M22 24l-3-6M27 23l-1-7" stroke="#3b3b3b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <circle cx="22" cy="34" r="1.500" fill="#2b2b2b" />
      <circle cx="28" cy="34" r="1.500" fill="#2b2b2b" />
      <path d="M22.500 38c1 1.300 3 1.300 4 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a ladybug"
  "busyday-3": (
    <>
      <path d="M26 17l-3-4M38 17l3-4" stroke="#2b2b2b" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="23" r="8" fill="#3b3b3b" />
      <circle cx="32" cy="37" r="15" fill="#e5484d" stroke="#b92f34" strokeWidth="1.500" />
      <path d="M32 24v28" stroke="#3b3b3b" strokeWidth="1.800" fill="none" />
      <circle cx="24" cy="35" r="3" fill="#3b3b3b" />
      <circle cx="40" cy="35" r="3" fill="#3b3b3b" />
      <circle cx="26" cy="45" r="2.500" fill="#3b3b3b" />
      <circle cx="38" cy="45" r="2.500" fill="#3b3b3b" />
      <circle cx="29" cy="22" r="1.500" fill="#ffffff" />
      <circle cx="35" cy="22" r="1.500" fill="#ffffff" />
    </>
  ),
  // "a butterfly"
  "busyday-4": (
    <>
      <path d="M30 22c-2-5-6-7-8-6M34 22c2-5 6-7 8-6" stroke="#5b3a29" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <path d="M31 30c-4-12-14-14-18-8-3 6 3 14 18 12z" fill="#a77be8" stroke="#7a52c4" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M33 30c4-12 14-14 18-8 3 6-3 14-18 12z" fill="#a77be8" stroke="#7a52c4" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M31 36c-8-2-14 2-12 9 2 5 9 3 12-9z" fill="#f28cb1" stroke="#d1578a" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M33 36c8-2 14 2 12 9-2 5-9 3-12-9z" fill="#f28cb1" stroke="#d1578a" strokeWidth="1.500" strokeLinejoin="round" />
      <circle cx="21" cy="26" r="2.500" fill="#ffe27a" />
      <circle cx="43" cy="26" r="2.500" fill="#ffe27a" />
      <rect x="29.500" y="20" width="5" height="28" rx="2.500" fill="#5b3a29" />
      <circle cx="32" cy="22" r="3.500" fill="#5b3a29" />
    </>
  ),
  // "a bunny"
  "busyday-5": (
    <>
      <ellipse cx="25" cy="19" rx="4.500" ry="10" fill="#f3f3f7" stroke="#aeb0c4" strokeWidth="1.500" />
      <ellipse cx="39" cy="19" rx="4.500" ry="10" fill="#f3f3f7" stroke="#aeb0c4" strokeWidth="1.500" />
      <ellipse cx="25" cy="20" rx="2" ry="6.500" fill="#f6a6c1" />
      <ellipse cx="39" cy="20" rx="2" ry="6.500" fill="#f6a6c1" />
      <ellipse cx="32" cy="38" rx="16" ry="13" fill="#f3f3f7" stroke="#aeb0c4" strokeWidth="1.500" />
      <circle cx="26" cy="36" r="1.500" fill="#2b2b2b" />
      <circle cx="38" cy="36" r="1.500" fill="#2b2b2b" />
      <ellipse cx="32" cy="40" rx="2" ry="1.500" fill="#f27a9b" />
      <path d="M32 41.500v2M29 44c1.500 1.500 4.500 1.500 6 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <circle cx="22" cy="41" r="2.500" fill="#f9c6d6" />
      <circle cx="42" cy="41" r="2.500" fill="#f9c6d6" />
    </>
  ),
  // "a fox"
  "busyday-6": (
    <>
      <polygon points="14,12 28,24 16,34" fill="#f08a3c" stroke="#c9631a" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="50,12 36,24 48,34" fill="#f08a3c" stroke="#c9631a" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="16,16 24,24 17,29" fill="#3b2a22" />
      <polygon points="48,16 40,24 47,29" fill="#3b2a22" />
      <path d="M14 30c4-6 10-8 18-8s14 2 18 8c-1 10-8 20-18 22-10-2-17-12-18-22z" fill="#f08a3c" stroke="#c9631a" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M17 34c5 1 10 4 15 10 5-6 10-9 15-10-2 9-8 16-15 18-7-2-13-9-15-18z" fill="#ffffff" />
      <circle cx="25" cy="34" r="1.500" fill="#2b2b2b" />
      <circle cx="39" cy="34" r="1.500" fill="#2b2b2b" />
      <circle cx="32" cy="47" r="2.200" fill="#2b2b2b" />
    </>
  ),
  // "a hedgehog"
  "busyday-8": (
    <>
      <path d="M14 46l1-9-3-3 5-2-1-6 6 3 2-7 5 5 4-6 3 6 6-3 0 7 6-1-2 7 5 3-5 4 1 6z" fill="#7a5230" stroke="#5a3a1f" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M26 46H50l-2-8c-3-6-10-9-16-7-5 2-8 7-6 15z" fill="#a9774b" />
      <path d="M12 44c0-6 5-10 11-9 5 1 7 6 6 11z" fill="#f2d2a9" stroke="#c9a173" strokeWidth="1.200" />
      <circle cx="11.500" cy="43.500" r="2.200" fill="#2b2b2b" />
      <circle cx="21" cy="41" r="1.500" fill="#2b2b2b" />
      <path d="M17 45c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <ellipse cx="26" cy="49" rx="4" ry="2.500" fill="#f2d2a9" />
      <ellipse cx="42" cy="49" rx="4" ry="2.500" fill="#f2d2a9" />
    </>
  ),
  // "a cat"
  "busyday-10": (
    <>
      <polygon points="16,30 17,13 30,23" fill="#9fb0c8" stroke="#6f819d" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="48,30 47,13 34,23" fill="#9fb0c8" stroke="#6f819d" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="19,26 19.500,18 25,23" fill="#f6a6c1" />
      <polygon points="45,26 44.500,18 39,23" fill="#f6a6c1" />
      <ellipse cx="32" cy="37" rx="17" ry="14" fill="#9fb0c8" stroke="#6f819d" strokeWidth="1.500" />
      <path d="M32 24v5M27 25l1 4M37 25l-1 4" stroke="#6f819d" strokeWidth="1.800" strokeLinecap="round" fill="none" />
      <circle cx="25" cy="36" r="1.800" fill="#2b2b2b" />
      <circle cx="39" cy="36" r="1.800" fill="#2b2b2b" />
      <polygon points="30,41 34,41 32,43.500" fill="#f27a9b" />
      <path d="M32 43.500v1.500M28.500 46c1.500 1.200 2.500 1 3.500-1 1 2 2 2.200 3.500 1" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M14 40l8 1M14 45l8-2M50 40l-8 1M50 45l-8-2" stroke="#6f819d" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a panda"
  "busyday-12": (
    <>
      <circle cx="19" cy="21" r="6" fill="#2b2b2b" />
      <circle cx="45" cy="21" r="6" fill="#2b2b2b" />
      <ellipse cx="32" cy="35" rx="18" ry="15" fill="#ffffff" stroke="#9a9aa5" strokeWidth="1.500" />
      <ellipse cx="24" cy="33" rx="4.500" ry="5.500" fill="#2b2b2b" transform="rotate(20 24 33)" />
      <ellipse cx="40" cy="33" rx="4.500" ry="5.500" fill="#2b2b2b" transform="rotate(-20 40 33)" />
      <circle cx="24.500" cy="33" r="1.500" fill="#ffffff" />
      <circle cx="39.500" cy="33" r="1.500" fill="#ffffff" />
      <ellipse cx="32" cy="40" rx="3" ry="2.200" fill="#2b2b2b" />
      <path d="M28.500 44c1.800 2 5.200 2 7 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),

  // "a light bulb"
  "ideas-1": (
    <>
      <path d="M32 8v3M15 17l2 2M49 17l-2 2M10 30h3M51 30h3" stroke="#f2b84b" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M32 14c-8 0-14 6-14 14 0 5 3 8 5 11 1 2 1 4 1 5h16c0-1 0-3 1-5 2-3 5-6 5-11 0-8-6-14-14-14z" fill="#ffd84d" stroke="#e0a800" strokeWidth="2" strokeLinejoin="round" />
      <rect x="25" y="44" width="14" height="7" rx="2.500" fill="#8b93a1" />
      <path d="M26 47.500h12" stroke="#6b7280" strokeWidth="1.300" fill="none" />
      <circle cx="27" cy="29" r="1.500" fill="#2b2b2b" />
      <circle cx="37" cy="29" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 33c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a sticky note"
  "ideas-3": (
    <>
      <path d="M16 16h32v22l-12 12H16z" fill="#ffe27a" stroke="#e0b93a" strokeWidth="2" strokeLinejoin="round" />
      <path d="M48 38H36v12z" fill="#f2c94c" stroke="#e0b93a" strokeWidth="1.500" strokeLinejoin="round" />
      <circle cx="32" cy="16" r="3.500" fill="#e5484d" />
      <path d="M22 26h20M22 32h14" stroke="#b8923a" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M22 41c2-3 4 3 6 0" stroke="#b8923a" strokeWidth="1.500" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a notebook"
  "ideas-5": (
    <>
      <rect x="18" y="12" width="30" height="40" rx="4" fill="#5b8def" stroke="#3f68bd" strokeWidth="2" />
      <rect x="18" y="12" width="7" height="40" rx="3" fill="#3f68bd" />
      <circle cx="21.500" cy="20" r="1.500" fill="#fffbe8" />
      <circle cx="21.500" cy="32" r="1.500" fill="#fffbe8" />
      <circle cx="21.500" cy="44" r="1.500" fill="#fffbe8" />
      <rect x="29" y="20" width="14" height="14" rx="2.500" fill="#fffbe8" />
      <circle cx="33" cy="26" r="1.200" fill="#2b2b2b" />
      <circle cx="39" cy="26" r="1.200" fill="#2b2b2b" />
      <path d="M34 29.500c1.200 1.200 3 1.200 4 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
      <path d="M40 12v10l3-2.500 3 2.500V12z" fill="#e5484d" />
    </>
  ),
  // "a pencil"
  "ideas-10": (
    <>
      <polygon points="14,50 25.500,45.500 18.500,38.500" fill="#f3d2a2" stroke="#c9a173" strokeWidth="1.200" strokeLinejoin="round" />
      <polygon points="14,50 16.900,48.900 15.100,47.100" fill="#3a3a3a" />
      <polygon points="25.500,45.500 18.500,38.500 36.500,20.500 43.500,27.500" fill="#f6b73c" stroke="#d98f1a" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M22 42l18-18" stroke="#d98f1a" strokeWidth="1.200" strokeLinecap="round" fill="none" />
      <polygon points="36.500,20.500 43.500,27.500 47,24 40,17" fill="#b9c0cc" stroke="#8a93a6" strokeWidth="1.200" strokeLinejoin="round" />
      <polygon points="40,17 47,24 50.500,20.500 43.500,13.500" fill="#f28cb1" stroke="#d1578a" strokeWidth="1.200" strokeLinejoin="round" />
      <circle cx="30" cy="34" r="1.200" fill="#2b2b2b" />
      <circle cx="34" cy="30" r="1.200" fill="#2b2b2b" />
      <path d="M16 20l2 2M20 16l1 3M12 24l3 1" stroke="#f2b84b" strokeWidth="1.500" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a paint palette"
  "ideas-15": (
    <>
      <path d="M32 14c-12 0-20 8-20 18s8 18 18 18c4 0 5-3 3-6s0-6 4-6h6c5 0 7-4 7-9 0-8-8-15-18-15z" fill="#e8c08a" stroke="#b9884f" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="23" cy="27" r="4" fill="#e5484d" />
      <circle cx="32" cy="21" r="4" fill="#3f8fe0" />
      <circle cx="41" cy="25" r="4" fill="#4cb96b" />
      <circle cx="21" cy="38" r="4" fill="#f6c344" />
      <path d="M36 44l14-14" stroke="#8a5a3c" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <path d="M49 31l3-3" stroke="#a77be8" strokeWidth="3.500" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a telescope"
  "ideas-25": (
    <>
      <path d="M32 34L24 51M32 34l8 17M32 34v17" stroke="#6b5a48" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <polygon points="15.300,40.700 12.700,35.300 22.700,30.300 25.300,35.700" fill="#5b6b8a" stroke="#3f4c68" strokeWidth="1.200" strokeLinejoin="round" />
      <polygon points="26,37 22,29 36,22 40,30" fill="#4f8fd6" stroke="#3269ad" strokeWidth="1.200" strokeLinejoin="round" />
      <polygon points="40.700,31.400 35.300,20.600 47.300,14.600 52.700,25.400" fill="#f2b84b" stroke="#c98a1a" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M50 20l-3 6" stroke="#fffbe8" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <circle cx="18" cy="18" r="2" fill="#f6c344" />
      <path d="M18 13v2M18 21v2M13 18h2M21 18h2" stroke="#f6c344" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a crystal ball"
  "ideas-40": (
    <>
      <path d="M20 52c1-5 4-8 12-8s11 3 12 8z" fill="#8a5a3c" stroke="#5f3a22" strokeWidth="1.500" strokeLinejoin="round" />
      <circle cx="32" cy="30" r="16" fill="#b9a7f2" stroke="#7d62d6" strokeWidth="2" />
      <path d="M21 24a12 12 0 0 1 8-8" stroke="#ffffff" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <polygon points="36,20 37.500,24.500 42,26 37.500,27.500 36,32 34.500,27.500 30,26 34.500,24.500" fill="#ffe27a" />
      <polygon points="25,33 26,36 29,37 26,38 25,41 24,38 21,37 24,36" fill="#ffe27a" />
      <circle cx="40" cy="37" r="1.500" fill="#ffffff" />
    </>
  ),
  // "a treasure chest"
  "ideas-60": (
    <>
      <path d="M14 32a18 15 0 0 1 36 0z" fill="#c98b5b" stroke="#8a5a3c" strokeWidth="2" strokeLinejoin="round" />
      <rect x="14" y="32" width="36" height="18" rx="2.500" fill="#a9693c" stroke="#8a5a3c" strokeWidth="2" />
      <rect x="20" y="19" width="4" height="31" fill="#f2b84b" />
      <rect x="40" y="19" width="4" height="31" fill="#f2b84b" />
      <rect x="14" y="31" width="36" height="3" fill="#f2b84b" />
      <rect x="28" y="30" width="8" height="10" rx="2" fill="#ffd25f" stroke="#c98a1a" strokeWidth="1.500" />
      <circle cx="32" cy="34.500" r="1.500" fill="#2b2b2b" />
      <path d="M32 35.500v2.500" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
      <path d="M50 14l1.500 3 3 1.500-3 1.500-1.500 3-1.500-3-3-1.500 3-1.500z" fill="#f6c344" />
    </>
  ),

  // "a paper plane"
  "features-1": (
    <>
      <polygon points="12,30 52,14 36,50 29,36" fill="#9bd7f7" stroke="#3f8fc0" strokeWidth="1.800" strokeLinejoin="round" />
      <polygon points="29,36 52,14 33,31" fill="#5aa9dc" stroke="#3f8fc0" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="29,36 36,50 33,39" fill="#7cc0ea" stroke="#3f8fc0" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M12 44c4 0 4-4 8-4M14 50c3 0 3-3 6-3" stroke="#5aa9dc" strokeWidth="1.500" strokeLinecap="round" strokeDasharray="2 3" fill="none" />
    </>
  ),
  // "a paper boat"
  "features-2": (
    <>
      <polygon points="32,13 32,37 16,37" fill="#ffffff" stroke="#b9a98a" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="32,22 32,37 46,37" fill="#ffe0b0" stroke="#d9b47a" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M12 37h40l-8 11H20z" fill="#f2a65a" stroke="#c9782a" strokeWidth="1.800" strokeLinejoin="round" />
      <circle cx="27" cy="42" r="1.200" fill="#2b2b2b" />
      <circle cx="37" cy="42" r="1.200" fill="#2b2b2b" />
      <path d="M12 52c3-3 6 3 10 0s6 3 10 0 6 3 10 0 6 3 10 0" stroke="#4f9fd6" strokeWidth="2" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a kite"
  "features-3": (
    <>
      <polygon points="32,11 47,28 32,45 17,28" fill="#f27a8a" stroke="#c9485a" strokeWidth="1.800" strokeLinejoin="round" />
      <path d="M32 11v34M17 28h30" stroke="#ffe0e6" strokeWidth="1.500" fill="none" />
      <path d="M32 45c-7 3 7 5 0 8" stroke="#6b7280" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <polygon points="29,48 33,48.500 29.500,51" fill="#4f8fd6" />
      <polygon points="35,50 39,48 38,52" fill="#f6c344" />
      <circle cx="27.500" cy="26" r="1.500" fill="#2b2b2b" />
      <circle cx="36.500" cy="26" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 30c1.200 1.500 3.800 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a bicycle"
  "features-5": (
    <>
      <circle cx="19" cy="40" r="9" fill="none" stroke="#3b4a5a" strokeWidth="2.500" />
      <circle cx="45" cy="40" r="9" fill="none" stroke="#3b4a5a" strokeWidth="2.500" />
      <circle cx="19" cy="40" r="1.500" fill="#3b4a5a" />
      <circle cx="45" cy="40" r="1.500" fill="#3b4a5a" />
      <path d="M19 40l7-13h13l6 13M26 27l6 13h-13M39 27l-7 13" stroke="#e8613c" strokeWidth="2.500" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M22 25h8" stroke="#2b2b2b" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M39 27l-2-5h5" stroke="#2b2b2b" strokeWidth="2.500" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="32" cy="40" r="2" fill="#f6c344" stroke="#c98a1a" strokeWidth="1" />
    </>
  ),
  // "a sailboat"
  "features-8": (
    <>
      <path d="M32 12V40" stroke="#6b5a48" strokeWidth="2" strokeLinecap="round" fill="none" />
      <polygon points="32,14 32,38 17,38" fill="#ffffff" stroke="#9aa3b2" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="35,20 35,38 48,38" fill="#ffd25f" stroke="#d99a1a" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="32,12 32,17 38,14.500" fill="#e5484d" />
      <path d="M13 40h38l-6 9H19z" fill="#e8613c" stroke="#b9411f" strokeWidth="1.800" strokeLinejoin="round" />
      <circle cx="26" cy="44" r="1.200" fill="#2b2b2b" />
      <circle cx="32" cy="44" r="1.200" fill="#2b2b2b" />
      <circle cx="38" cy="44" r="1.200" fill="#2b2b2b" />
      <path d="M12 53c3-2 6 2 10 0s6 2 10 0 6 2 10 0 6 2 10 0" stroke="#4f9fd6" strokeWidth="2" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a hot-air balloon"
  "features-12": (
    <>
      <path d="M32 12c-11 0-16 8-16 15 0 8 8 13 12 17h8c4-4 12-9 12-17 0-7-5-15-16-15z" fill="#f2698a" stroke="#c9405f" strokeWidth="1.800" strokeLinejoin="round" />
      <ellipse cx="32" cy="28" rx="6" ry="15" fill="#ffd25f" />
      <path d="M29 44l1 3M35 44l-1 3" stroke="#6b5a48" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <rect x="27" y="47" width="10" height="6" rx="1.500" fill="#a9693c" stroke="#7a4a28" strokeWidth="1.200" />
      <circle cx="29.500" cy="27" r="1.300" fill="#2b2b2b" />
      <circle cx="34.500" cy="27" r="1.300" fill="#2b2b2b" />
      <path d="M30 31c1 1.200 3 1.200 4 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // "an airplane"
  "features-20": (
    <>
      <path d="M27 30L12 40v3l15-4zM37 30l15 10v3l-15-4z" fill="#4f8fd6" stroke="#3269ad" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M28 46l-7 5v-2l5-6zM36 46l7 5v-2l-5-6z" fill="#4f8fd6" stroke="#3269ad" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M32 11c4 0 6 4 6 9v26c0 3-2 5-6 5s-6-2-6-5V20c0-5 2-9 6-9z" fill="#ffffff" stroke="#6b7a8f" strokeWidth="1.800" strokeLinejoin="round" />
      <path d="M28 20c1-3 7-3 8 0v3c-3 1-5 1-8 0z" fill="#8fd0f5" stroke="#4f9fd6" strokeWidth="1" />
      <circle cx="30" cy="31" r="1.200" fill="#2b2b2b" />
      <circle cx="34" cy="31" r="1.200" fill="#2b2b2b" />
      <path d="M30 34c1 1 3 1 4 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a rocket"
  "features-30": (
    <>
      <path d="M27 38c0 6 2 9 5 13 3-4 5-7 5-13z" fill="#ffb02e" />
      <path d="M29.500 38c0 3 1 5 2.500 7 1.500-2 2.500-4 2.500-7z" fill="#ffe27a" />
      <polygon points="23,34 14,46 23,43" fill="#e5484d" stroke="#b92f34" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="41,34 50,46 41,43" fill="#e5484d" stroke="#b92f34" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M32 10c8 6 10 16 10 28H22c0-12 2-22 10-28z" fill="#ffffff" stroke="#7c8aa0" strokeWidth="1.800" strokeLinejoin="round" />
      <path d="M32 10c3 2 5 5 7 10H25c2-5 4-8 7-10z" fill="#e5484d" />
      <circle cx="32" cy="29" r="5" fill="#8fd0f5" stroke="#4f7fa8" strokeWidth="1.800" />
      <path d="M30 28a3 3 0 0 1 2-2" stroke="#ffffff" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
};
