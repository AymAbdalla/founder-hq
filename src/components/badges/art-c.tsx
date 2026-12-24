// Badge pictures for the reminders, projects and depth families (64 by 64 box, fixed hex colors).
export const ART_C: Record<string, React.ReactNode> = {
  // "a bell"
  "reminders-1": (
    <>
      <circle cx="32" cy="15" r="3" fill="#c98a14" />
      <path d="M19 41c3-3 4-7 4-13a9 9 0 0 1 18 0c0 6 1 10 4 13z" fill="#f4b93a" stroke="#c98a14" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="17" y="40" width="30" height="5" rx="2.500" fill="#e8a523" stroke="#c98a14" strokeWidth="1.5" />
      <circle cx="32" cy="49" r="3.500" fill="#c98a14" />
      <circle cx="28" cy="31" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="31" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 34c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a note with a pin"
  "reminders-3": (
    <>
      <path d="M17 20h30v24l-7 8H17z" fill="#ffe27a" stroke="#d4a82e" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M40 52v-6a2 2 0 0 1 2-2h5z" fill="#f0c94f" stroke="#d4a82e" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M32 22v4" stroke="#9a9a9a" strokeWidth="1.500" strokeLinecap="round" />
      <circle cx="32" cy="19" r="4.500" fill="#e5484d" stroke="#b8323a" strokeWidth="1.200" />
      <circle cx="26" cy="35" r="1.500" fill="#2b2b2b" />
      <circle cx="38" cy="35" r="1.500" fill="#2b2b2b" />
      <path d="M29 38c1.500 2 4.500 2 6 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <path d="M22 45h12" stroke="#d4a82e" strokeWidth="1.500" strokeLinecap="round" />
    </>
  ),
  // "an envelope"
  "reminders-5": (
    <>
      <rect x="13" y="20" width="38" height="26" rx="4" fill="#f8efd8" stroke="#8a7a5a" strokeWidth="1.500" />
      <path d="M14 23l18 14 18-14" fill="none" stroke="#8a7a5a" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 33c-3-3-6-1-4 1l4 4 4-4c2-2-1-4-4-1z" fill="#e5484d" />
      <circle cx="21" cy="42" r="1.300" fill="#2b2b2b" />
      <circle cx="43" cy="42" r="1.300" fill="#2b2b2b" />
    </>
  ),
  // "a mailbox"
  "reminders-10": (
    <>
      <rect x="29" y="40" width="6" height="12" rx="1" fill="#8a5a3c" />
      <path d="M14 41V32a10 10 0 0 1 10-10h16a10 10 0 0 1 10 10v9z" fill="#4a86d8" stroke="#2f5fa8" strokeWidth="1.500" strokeLinejoin="round" />
      <rect x="47" y="14" width="3" height="14" rx="1.500" fill="#8a5a3c" />
      <rect x="49" y="14" width="7" height="6" rx="1.500" fill="#e5484d" />
      <circle cx="27" cy="32" r="1.500" fill="#2b2b2b" />
      <circle cx="37" cy="32" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 35c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a megaphone"
  "reminders-15": (
    <>
      <rect x="21" y="36" width="6" height="12" rx="3" fill="#8a5a3c" />
      <rect x="14" y="26" width="10" height="12" rx="3" fill="#c94c34" />
      <path d="M22 26l20-10v32L22 38z" fill="#ef6a4c" stroke="#c94c34" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M46 24c4 5 4 11 0 16" stroke="#f2b632" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <path d="M50 19c7 8 7 18 0 26" stroke="#f2b632" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="29" r="1.500" fill="#2b2b2b" />
      <circle cx="32" cy="38" r="1.500" fill="#2b2b2b" />
    </>
  ),
  // "a pigeon"
  "reminders-25": (
    <>
      <path d="M14 36l-4-8 12 3z" fill="#7d8aa0" />
      <ellipse cx="29" cy="36" rx="15" ry="11" fill="#9aa7b8" stroke="#7d8aa0" strokeWidth="1.300" />
      <circle cx="41" cy="25" r="7" fill="#9aa7b8" stroke="#7d8aa0" strokeWidth="1.300" />
      <path d="M46 24l7 2.500-7 2.500z" fill="#f29a3a" />
      <path d="M20 34c4-3 12-3 15 3-5 4-12 3-15-3z" fill="#7d8aa0" />
      <path d="M37 29c3 2 7 1 8-1" stroke="#4aa86b" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <circle cx="42" cy="23" r="1.500" fill="#2b2b2b" />
      <path d="M27 47v4M33 47v4" stroke="#f29a3a" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // "an elephant"
  "reminders-40": (
    <>
      <circle cx="16" cy="30" r="8" fill="#9aa7b8" stroke="#7d8aa0" strokeWidth="1.300" />
      <circle cx="48" cy="30" r="8" fill="#9aa7b8" stroke="#7d8aa0" strokeWidth="1.300" />
      <circle cx="16" cy="30" r="4.500" fill="#f2b3c0" />
      <circle cx="48" cy="30" r="4.500" fill="#f2b3c0" />
      <circle cx="32" cy="28" r="14" fill="#b4c0d0" stroke="#7d8aa0" strokeWidth="1.300" />
      <path d="M32 34v11c0 4 6 4 6 0" stroke="#9aa7b8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="26" cy="26" r="1.500" fill="#2b2b2b" />
      <circle cx="38" cy="26" r="1.500" fill="#2b2b2b" />
      <path d="M23 34c-3 2-3 6-1 8" stroke="#f4efe0" strokeWidth="3" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a wind chime"
  "reminders-60": (
    <>
      <rect x="14" y="14" width="36" height="5" rx="2.500" fill="#8a5a3c" />
      <path d="M20 19v8M28 19v12M36 19v10M44 19v6M32 19v21" stroke="#7d6a55" strokeWidth="1.200" strokeLinecap="round" />
      <rect x="17.500" y="27" width="5" height="16" rx="2.500" fill="#3fb5a8" stroke="#2b8a80" strokeWidth="1" />
      <rect x="25.500" y="31" width="5" height="20" rx="2.500" fill="#4fc3b6" stroke="#2b8a80" strokeWidth="1" />
      <rect x="33.500" y="29" width="5" height="18" rx="2.500" fill="#3fb5a8" stroke="#2b8a80" strokeWidth="1" />
      <rect x="41.500" y="25" width="5" height="14" rx="2.500" fill="#4fc3b6" stroke="#2b8a80" strokeWidth="1" />
      <circle cx="32" cy="42" r="3.500" fill="#f4b93a" stroke="#c98a14" strokeWidth="1.200" />
    </>
  ),
  // "a brick"
  "projects-1": (
    <>
      <polygon points="13,28 20,21 54,21 47,28" fill="#ec9577" stroke="#b5533a" strokeWidth="1.200" strokeLinejoin="round" />
      <polygon points="47,28 54,21 54,40 47,47" fill="#b8533a" stroke="#b5533a" strokeWidth="1.200" strokeLinejoin="round" />
      <rect x="13" y="28" width="34" height="19" rx="1.500" fill="#d9694a" stroke="#b5533a" strokeWidth="1.200" />
      <circle cx="26" cy="36" r="1.500" fill="#2b2b2b" />
      <circle cx="35" cy="36" r="1.500" fill="#2b2b2b" />
      <path d="M27 40c1 1.500 6 1.500 7 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a shed"
  "projects-2": (
    <>
      <polygon points="16,36 48,29 48,50 16,50" fill="#c9a06a" stroke="#8f6a3a" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="11,36 15,30 53,22 53,28 11,41" fill="#7d8aa0" stroke="#5a667a" strokeWidth="1.200" strokeLinejoin="round" />
      <rect x="22" y="40" width="10" height="10" rx="1" fill="#8a5a3c" />
      <circle cx="29.500" cy="45" r="1" fill="#f4b93a" />
      <rect x="37" y="37" width="7" height="7" rx="1" fill="#ffe9a0" stroke="#8f6a3a" strokeWidth="1.200" />
      <path d="M16 46h32" stroke="#8f6a3a" strokeWidth="0.800" opacity="0.500" />
    </>
  ),
  // "a cottage"
  "projects-3": (
    <>
      <rect x="39" y="17" width="5" height="12" fill="#a05a45" />
      <rect x="16" y="32" width="32" height="19" fill="#f6e5c3" stroke="#b89a62" strokeWidth="1.300" />
      <polygon points="11,34 32,15 53,34" fill="#c9553d" stroke="#9a3a28" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M28 51v-8a4 4 0 0 1 8 0v8z" fill="#8a5a3c" />
      <circle cx="22" cy="40" r="3" fill="#bfe4f5" stroke="#6b8fa5" strokeWidth="1.200" />
      <circle cx="42" cy="40" r="3" fill="#bfe4f5" stroke="#6b8fa5" strokeWidth="1.200" />
      <circle cx="19" cy="51" r="2" fill="#f27aa0" />
      <circle cx="45" cy="51" r="2" fill="#f27aa0" />
    </>
  ),
  // "a house"
  "projects-4": (
    <>
      <rect x="18" y="26" width="28" height="26" rx="1" fill="#f0a58a" stroke="#c26f55" strokeWidth="1.500" />
      <polygon points="14,27 32,12 50,27" fill="#6b5b95" stroke="#4a3d70" strokeWidth="1.500" strokeLinejoin="round" />
      <rect x="22" y="30" width="7" height="7" rx="1" fill="#fff0b0" stroke="#c26f55" strokeWidth="1.200" />
      <rect x="35" y="30" width="7" height="7" rx="1" fill="#fff0b0" stroke="#c26f55" strokeWidth="1.200" />
      <rect x="22" y="40" width="7" height="7" rx="1" fill="#fff0b0" stroke="#c26f55" strokeWidth="1.200" />
      <rect x="35" y="40" width="7" height="12" rx="1" fill="#8a5a3c" />
      <path d="M22 52h7" stroke="#c26f55" strokeWidth="1.500" strokeLinecap="round" />
    </>
  ),
  // "a shop"
  "projects-5": (
    <>
      <rect x="14" y="28" width="36" height="24" fill="#ffd78a" stroke="#c9a04a" strokeWidth="1.300" />
      <rect x="12" y="19" width="8" height="9" fill="#e5484d" />
      <rect x="20" y="19" width="8" height="9" fill="#fbe9c4" stroke="#e0c58a" strokeWidth="0.600" />
      <rect x="28" y="19" width="8" height="9" fill="#e5484d" />
      <rect x="36" y="19" width="8" height="9" fill="#fbe9c4" stroke="#e0c58a" strokeWidth="0.600" />
      <rect x="44" y="19" width="8" height="9" fill="#e5484d" />
      <path d="M12 28a4 4 0 0 0 8 0a4 4 0 0 0 8 0a4 4 0 0 0 8 0a4 4 0 0 0 8 0a4 4 0 0 0 8 0" fill="#fbe9c4" stroke="#c9a04a" strokeWidth="0.800" />
      <rect x="17" y="36" width="14" height="10" rx="1.500" fill="#bfe4f5" stroke="#6b8fa5" strokeWidth="1.200" />
      <rect x="36" y="36" width="10" height="16" rx="1.500" fill="#8a5a3c" />
    </>
  ),
  // "a factory"
  "projects-6": (
    <>
      <rect x="38" y="16" width="7" height="18" fill="#6b7280" />
      <circle cx="40" cy="13" r="3" fill="#d7dde8" stroke="#a8b1c2" strokeWidth="1" />
      <circle cx="46" cy="10.500" r="2.500" fill="#d7dde8" stroke="#a8b1c2" strokeWidth="1" />
      <polygon points="13,36 13,26 22,34 22,26 31,34 31,26 40,34 40,26 51,34 51,52 13,52" fill="#8d97a8" stroke="#5f6a7d" strokeWidth="1.300" strokeLinejoin="round" />
      <rect x="17" y="38" width="6" height="6" rx="1" fill="#ffe27a" />
      <rect x="27" y="38" width="6" height="6" rx="1" fill="#ffe27a" />
      <rect x="37" y="42" width="9" height="10" rx="1" fill="#5f6a7d" />
      <path d="M13 48h18" stroke="#5f6a7d" strokeWidth="1.200" />
    </>
  ),
  // "a tall building"
  "projects-8": (
    <>
      <path d="M32 12v5" stroke="#5a6a7a" strokeWidth="1.500" strokeLinecap="round" />
      <circle cx="32" cy="12" r="1.500" fill="#e5484d" />
      <rect x="21" y="17" width="22" height="35" rx="2" fill="#5aa9b8" stroke="#3a7886" strokeWidth="1.500" />
      <rect x="25" y="21" width="5" height="5" rx="1" fill="#fff2a8" />
      <rect x="34" y="21" width="5" height="5" rx="1" fill="#fff2a8" />
      <rect x="25" y="29" width="5" height="5" rx="1" fill="#fff2a8" />
      <rect x="34" y="29" width="5" height="5" rx="1" fill="#d6f0f5" />
      <rect x="25" y="37" width="5" height="5" rx="1" fill="#d6f0f5" />
      <rect x="34" y="37" width="5" height="5" rx="1" fill="#fff2a8" />
      <rect x="28" y="45" width="8" height="7" rx="1" fill="#3a7886" />
    </>
  ),
  // "a castle"
  "projects-10": (
    <>
      <path d="M32 26V13" stroke="#6b5b4a" strokeWidth="1.300" strokeLinecap="round" />
      <polygon points="32,13 40,16.500 32,20" fill="#e5484d" />
      <rect x="14" y="22" width="10" height="30" fill="#aeb6c4" stroke="#7d8698" strokeWidth="1.200" />
      <rect x="40" y="22" width="10" height="30" fill="#aeb6c4" stroke="#7d8698" strokeWidth="1.200" />
      <rect x="24" y="30" width="16" height="22" fill="#c3cad6" stroke="#7d8698" strokeWidth="1.200" />
      <rect x="14" y="18" width="3.500" height="4" fill="#aeb6c4" stroke="#7d8698" strokeWidth="1" />
      <rect x="20.500" y="18" width="3.500" height="4" fill="#aeb6c4" stroke="#7d8698" strokeWidth="1" />
      <rect x="40" y="18" width="3.500" height="4" fill="#aeb6c4" stroke="#7d8698" strokeWidth="1" />
      <rect x="46.500" y="18" width="3.500" height="4" fill="#aeb6c4" stroke="#7d8698" strokeWidth="1" />
      <rect x="25" y="26" width="3.500" height="4" fill="#c3cad6" stroke="#7d8698" strokeWidth="1" />
      <rect x="35.500" y="26" width="3.500" height="4" fill="#c3cad6" stroke="#7d8698" strokeWidth="1" />
      <path d="M28 52v-7a4 4 0 0 1 8 0v7z" fill="#6b4a33" />
      <rect x="18" y="30" width="2.500" height="6" rx="1.200" fill="#5f6a7d" />
      <rect x="43.500" y="30" width="2.500" height="6" rx="1.200" fill="#5f6a7d" />
    </>
  ),
  // "a pebble"
  "depth-1": (
    <>
      <ellipse cx="32" cy="41" rx="17" ry="11" fill="#a8aeb8" stroke="#7d8594" strokeWidth="1.500" />
      <ellipse cx="25" cy="36" rx="5" ry="2.500" fill="#c4c9d2" />
      <circle cx="27" cy="41" r="1.500" fill="#2b2b2b" />
      <circle cx="37" cy="41" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 44c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a pickaxe"
  "depth-5": (
    <>
      <ellipse cx="40" cy="51" rx="9" ry="3.500" fill="#a8aeb8" stroke="#7d8594" strokeWidth="1.200" />
      <path d="M26 50L33 20" stroke="#8a5a3c" strokeWidth="4.500" strokeLinecap="round" />
      <path d="M14 29Q33 8 52 29" stroke="#8793a6" strokeWidth="5.500" strokeLinecap="round" fill="none" />
      <path d="M14 29Q33 8 52 29" stroke="#a9b4c4" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <rect x="29" y="18" width="8" height="5" rx="2" fill="#5f6a7d" />
      <path d="M17 22l-3-3M49 22l3-3" stroke="#f2b632" strokeWidth="1.500" strokeLinecap="round" />
    </>
  ),
  // "a mine cart"
  "depth-10": (
    <>
      <circle cx="25" cy="23" r="4.500" fill="#f2b632" stroke="#c98a14" strokeWidth="1.200" />
      <circle cx="33" cy="21" r="4" fill="#6fb1e8" stroke="#3f7fb8" strokeWidth="1.200" />
      <circle cx="40" cy="23" r="4" fill="#f2b632" stroke="#c98a14" strokeWidth="1.200" />
      <polygon points="14,27 50,27 45,45 19,45" fill="#b5764a" stroke="#8a5430" strokeWidth="1.500" strokeLinejoin="round" />
      <rect x="12" y="25" width="40" height="5" rx="2.500" fill="#8a5430" />
      <circle cx="22" cy="49" r="4.500" fill="#4b5563" />
      <circle cx="42" cy="49" r="4.500" fill="#4b5563" />
      <circle cx="22" cy="49" r="1.500" fill="#9aa4b4" />
      <circle cx="42" cy="49" r="1.500" fill="#9aa4b4" />
      <circle cx="27" cy="36" r="1.500" fill="#2b2b2b" />
      <circle cx="37" cy="36" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 39c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // "a purple crystal"
  "depth-20": (
    <>
      <polygon points="22,30 16,41 19,51 28,51 28,36" fill="#b98ae0" stroke="#7d3fb0" strokeWidth="1.200" strokeLinejoin="round" />
      <polygon points="42,33 49,41 47,51 37,51 38,38" fill="#b98ae0" stroke="#7d3fb0" strokeWidth="1.200" strokeLinejoin="round" />
      <polygon points="32,12 40,22 39,51 25,51 24,22" fill="#a66bd6" stroke="#7d3fb0" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="32,12 40,22 39,51 32,51" fill="#8a4fc0" />
      <path d="M28 24l-1 22" stroke="#d9bcf2" strokeWidth="2" strokeLinecap="round" />
      <path d="M24 22h16" stroke="#7d3fb0" strokeWidth="1" />
    </>
  ),
  // "an emerald"
  "depth-35": (
    <>
      <polygon points="26,14 38,14 45,21 45,43 38,50 26,50 19,43 19,21" fill="#2fb36d" stroke="#1b7f4b" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="29,20 35,20 39,24 39,40 35,44 29,44 25,40 25,24" fill="#5fd394" stroke="#1b7f4b" strokeWidth="1" strokeLinejoin="round" />
      <path d="M26 14l3 6M38 14l-3 6M45 21l-6 3M45 43l-6-3M38 50l-3-6M26 50l3-6M19 43l6-3M19 21l6 3" stroke="#1b7f4b" strokeWidth="1" strokeLinecap="round" />
      <path d="M28 25v8" stroke="#c9f5dc" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // "a ruby"
  "depth-50": (
    <>
      <ellipse cx="32" cy="32" rx="15" ry="19" fill="#d6334f" stroke="#9c1d36" strokeWidth="1.500" />
      <ellipse cx="32" cy="32" rx="8" ry="11" fill="#b8213f" stroke="#9c1d36" strokeWidth="1" />
      <path d="M32 13v8M32 43v8M17 32h7M40 32h7M21 20l5 6M43 20l-5 6M21 44l5-6M43 44l-5-6" stroke="#9c1d36" strokeWidth="1" strokeLinecap="round" />
      <ellipse cx="26" cy="23" rx="2.500" ry="4" fill="#f58ea0" transform="rotate(25 26 23)" />
    </>
  ),
  // "a diamond"
  "depth-75": (
    <>
      <polygon points="20,20 44,20 53,29 32,52 11,29" fill="#6cc9e6" stroke="#3a9ab8" strokeWidth="1.500" strokeLinejoin="round" />
      <polygon points="20,20 44,20 53,29 11,29" fill="#a5ecfa" stroke="#3a9ab8" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M20 20l6 9 6-9 6 9 6-9M26 29l6 23 6-23" stroke="#3a9ab8" strokeWidth="1.200" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M46 12v6M43 15h6" stroke="#ffc83d" strokeWidth="1.800" strokeLinecap="round" />
    </>
  ),
  // "a crown"
  "depth-100": (
    <>
      <polygon points="16,41 13,22 24,31 32,17 40,31 51,22 48,41" fill="#f7c948" stroke="#c98a14" strokeWidth="1.500" strokeLinejoin="round" />
      <rect x="16" y="40" width="32" height="9" rx="2.500" fill="#e8a523" stroke="#c98a14" strokeWidth="1.500" />
      <circle cx="13" cy="21" r="3" fill="#e5484d" stroke="#9c1d36" strokeWidth="1" />
      <circle cx="32" cy="16" r="3.500" fill="#3a86e6" stroke="#2b5fa8" strokeWidth="1" />
      <circle cx="51" cy="21" r="3" fill="#e5484d" stroke="#9c1d36" strokeWidth="1" />
      <circle cx="24" cy="44.500" r="2" fill="#4fc27a" />
      <circle cx="32" cy="44.500" r="2" fill="#e5484d" />
      <circle cx="40" cy="44.500" r="2" fill="#4fc27a" />
      <circle cx="28" cy="35" r="1.300" fill="#2b2b2b" />
      <circle cx="36" cy="35" r="1.300" fill="#2b2b2b" />
    </>
  ),
};
