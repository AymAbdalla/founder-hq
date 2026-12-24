// Badge pictures for the "captured", "ticks" and "challenge" families, drawn in a 64 by 64 box.
export const ART_D: Record<string, React.ReactNode> = {
  // a seashell
  "captured-1": (
    <>
      <path d="M27 46h10l2 5H25z" fill="#d9776f" />
      <path d="M32 47L15 31c-1-9 7-14 17-14s18 5 17 14z" fill="#f9b8ac" stroke="#d9776f" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M32 47L21 21M32 47V17M32 47l11-26M32 47L16 33M32 47l16-14" stroke="#e58b80" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      <circle cx="28" cy="35" r="1.5" fill="#2b2b2b" />
      <circle cx="36" cy="35" r="1.5" fill="#2b2b2b" />
      <path d="M29.500 38c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </>
  ),
  // a starfish
  "captured-10": (
    <>
      <polygon points="32,12 37.3,24.7 51,25.8 40.6,34.8 43.8,48.2 32,41 20.2,48.2 23.4,34.8 13,25.8 26.7,24.7" fill="#ff9a4d" stroke="#ff9a4d" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="32" cy="20" r="1.2" fill="#e8742a" />
      <circle cx="45" cy="28" r="1.2" fill="#e8742a" />
      <circle cx="40" cy="43" r="1.2" fill="#e8742a" />
      <circle cx="24" cy="43" r="1.2" fill="#e8742a" />
      <circle cx="19" cy="28" r="1.2" fill="#e8742a" />
      <circle cx="28" cy="31" r="1.5" fill="#2b2b2b" />
      <circle cx="36" cy="31" r="1.5" fill="#2b2b2b" />
      <path d="M29.500 34c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </>
  ),
  // a fish
  "captured-25": (
    <>
      <polygon points="41,32 53,22 53,42" fill="#f08a24" stroke="#f08a24" strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="30" cy="32" rx="16" ry="11" fill="#ffa940" />
      <path d="M26 21c-3 4-3 18 0 22M34 22c3 4 3 17 0 20" stroke="#f08a24" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M28 40c-3 5-6 6-8 6 0-3 2-5 5-6z" fill="#f08a24" />
      <circle cx="21" cy="29" r="2.200" fill="#ffffff" />
      <circle cx="21" cy="29" r="1.300" fill="#2b2b2b" />
      <path d="M16 35c1.500 1.500 3 1.500 4 .5" stroke="#2b2b2b" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      <circle cx="14" cy="22" r="2" fill="none" stroke="#5aa9d6" strokeWidth="1.2" />
    </>
  ),
  // a crab
  "captured-50": (
    <>
      <path d="M20 40l-6 6M23 43l-5 7M44 40l6 6M41 43l5 7" stroke="#d9473f" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <path d="M22 30l-6-8M42 30l6-8" stroke="#d9473f" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <circle cx="15" cy="19" r="5.500" fill="#ef5b52" stroke="#d9473f" strokeWidth="1.200" />
      <circle cx="49" cy="19" r="5.500" fill="#ef5b52" stroke="#d9473f" strokeWidth="1.200" />
      <ellipse cx="32" cy="37" rx="16" ry="10" fill="#ef5b52" stroke="#d9473f" strokeWidth="1.200" />
      <path d="M27 27v-4M37 27v-4" stroke="#d9473f" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="27" cy="22" r="2.400" fill="#ffffff" stroke="#d9473f" strokeWidth="1" />
      <circle cx="37" cy="22" r="2.400" fill="#ffffff" stroke="#d9473f" strokeWidth="1" />
      <circle cx="27" cy="22" r="1.100" fill="#2b2b2b" />
      <circle cx="37" cy="22" r="1.100" fill="#2b2b2b" />
      <path d="M28.500 38c1.500 2 5.500 2 7 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a seahorse
  "captured-100": (
    <>
      <path d="M33 24c-8 5-7 13-2 17 4 4 2 9-4 9" stroke="#f5b324" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="26" cy="46" r="4" fill="none" stroke="#f5b324" strokeWidth="3.500" />
      <circle cx="36" cy="20" r="7.500" fill="#f5b324" />
      <path d="M41 21h9" stroke="#f5b324" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M30 14l-2-4M34 12.500l-1-4.500M38 13l1-4" stroke="#e08a12" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M40 33c5 0 8 3 7 7-4-1-7-3-7-7z" fill="#e08a12" />
      <path d="M32 31c1.500 1 1.500 4 0 6M33 40c1.500 1 1.500 3 0 5" stroke="#e08a12" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <circle cx="36" cy="19" r="1.500" fill="#2b2b2b" />
      <path d="M40 24c1.500 1 3 1 4 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a turtle
  "captured-200": (
    <>
      <ellipse cx="22" cy="46" rx="5" ry="3.500" fill="#8bc46a" />
      <ellipse cx="42" cy="46" rx="5" ry="3.500" fill="#8bc46a" />
      <path d="M12 40l-4 2 4 1z" fill="#8bc46a" />
      <circle cx="51" cy="36" r="6.500" fill="#8bc46a" />
      <path d="M13 44c-1-14 7-22 19-22s20 8 19 22z" fill="#3fa05b" stroke="#2e7d46" strokeWidth="1.400" strokeLinejoin="round" />
      <path d="M32 22v22M22 28l5 6-5 5M42 28l-5 6 5 5M27 34h10" stroke="#2e7d46" strokeWidth="1.400" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="52.500" cy="34.500" r="1.400" fill="#2b2b2b" />
      <path d="M50 39c1.500 1 3 1 4 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // an octopus
  "captured-350": (
    <>
      <path d="M19 36c-4 6-1 12 3 11M26 38c-2 6 0 11 3 10M38 38c2 6 0 11-3 10M45 36c4 6 1 12-3 11" stroke="#a96ad9" strokeWidth="5" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="27" r="14" fill="#b77ae3" />
      <ellipse cx="26" cy="20" rx="3" ry="2" fill="#d4a8f0" />
      <circle cx="26" cy="28" r="2" fill="#ffffff" />
      <circle cx="38" cy="28" r="2" fill="#ffffff" />
      <circle cx="26" cy="28.500" r="1.200" fill="#2b2b2b" />
      <circle cx="38" cy="28.500" r="1.200" fill="#2b2b2b" />
      <path d="M29 34c1.500 2 4.500 2 6 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <circle cx="21" cy="33" r="1.800" fill="#f2a0c0" />
      <circle cx="43" cy="33" r="1.800" fill="#f2a0c0" />
    </>
  ),
  // a whale
  "captured-500": (
    <>
      <path d="M31 22c0-4 2-6 0-9M31 22c0-4-3-5-5-7M31 22c0-4 3-5 5-7" stroke="#6ec6f0" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M44 34c4-1 7-5 8-10 3 1 5 3 5 6-1 5-6 8-13 8z" fill="#3d7fc4" />
      <ellipse cx="29" cy="36" rx="18" ry="12" fill="#4a90d9" />
      <path d="M13 40c4 6 12 8 20 6 6-1 11-5 13-9-5 5-12 8-20 8-5 0-10-1-13-5z" fill="#cfe8fa" />
      <path d="M26 44l5 4 4-5z" fill="#3d7fc4" />
      <circle cx="21" cy="33" r="1.600" fill="#2b2b2b" />
      <path d="M16 38c2 2 5 2 7 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <circle cx="26" cy="38" r="1.800" fill="#f2a0b0" />
    </>
  ),
  // a pair of cherries
  "ticks-1": (
    <>
      <path d="M22 40c1-12 6-18 14-22M42 40c-1-10-3-16-6-22" stroke="#4d8f3a" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M36 18c4-5 10-5 14-2-3 5-9 6-14 2z" fill="#5cc277" stroke="#3f9b57" strokeWidth="1.200" strokeLinejoin="round" />
      <circle cx="22" cy="42" r="9" fill="#e53a4d" />
      <circle cx="42" cy="42" r="9" fill="#d12c40" />
      <ellipse cx="19" cy="38.500" rx="2.500" ry="1.600" fill="#f58a98" />
      <ellipse cx="39" cy="38.500" rx="2.500" ry="1.600" fill="#f58a98" />
      <circle cx="19.500" cy="43" r="1.300" fill="#2b2b2b" />
      <circle cx="25.500" cy="43" r="1.300" fill="#2b2b2b" />
      <path d="M20.500 46c1 1 3 1 4 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // a strawberry
  "ticks-5": (
    <>
      <path d="M32 50c-9-4-17-12-16-21 1-6 6-9 11-8 3 1 4 2 5 2s2-1 5-2c5-1 10 2 11 8 1 9-7 17-16 21z" fill="#ee3f5a" stroke="#cf2b45" strokeWidth="1.300" strokeLinejoin="round" />
      <path d="M32 21l-8-5 4 7-8 0 7 3zM32 21l8-5-4 7 8 0-7 3z" fill="#4cae63" stroke="#3f9b57" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M32 21v-6" stroke="#3f9b57" strokeWidth="2.200" strokeLinecap="round" fill="none" />
      <circle cx="22" cy="30" r="1" fill="#ffe08a" />
      <circle cx="42" cy="30" r="1" fill="#ffe08a" />
      <circle cx="25" cy="40" r="1" fill="#ffe08a" />
      <circle cx="39" cy="40" r="1" fill="#ffe08a" />
      <circle cx="32" cy="46" r="1" fill="#ffe08a" />
      <circle cx="27" cy="33" r="1.500" fill="#2b2b2b" />
      <circle cx="37" cy="33" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 37c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a cookie
  "ticks-10": (
    <>
      <path d="M32 14c4 0 6 3 10 3 4 1 6 4 6 8 2 3 3 5 2 9-1 3-1 5-3 8-3 4-6 5-10 6-3 1-6 1-9 0-5-1-8-3-10-7-2-3-3-6-2-10 0-4 2-7 4-10 3-4 7-4 12-7z" fill="#e0a45a" stroke="#c4833a" strokeWidth="1.400" strokeLinejoin="round" />
      <ellipse cx="22" cy="27" rx="3" ry="2.400" fill="#5b3a29" />
      <ellipse cx="41" cy="24" rx="3" ry="2.400" fill="#5b3a29" />
      <ellipse cx="44" cy="38" rx="3" ry="2.400" fill="#5b3a29" />
      <ellipse cx="24" cy="42" rx="3" ry="2.400" fill="#5b3a29" />
      <ellipse cx="33" cy="19" rx="2.400" ry="2" fill="#5b3a29" />
      <circle cx="28" cy="32" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="32" r="1.500" fill="#2b2b2b" />
      <path d="M29 36c1.500 2 4.500 2 6 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a donut
  "ticks-25": (
    <>
      <path fillRule="evenodd" d="M13 32a19 19 0 1 0 38 0a19 19 0 1 0-38 0zM26 32a6 6 0 1 0 12 0a6 6 0 1 0-12 0z" fill="#e0a45a" stroke="#c4833a" strokeWidth="1.300" />
      <path fillRule="evenodd" d="M15.500 32c0-9 7-16.500 16.500-16.500S48.500 23 48.500 32 41 48.500 32 48.500 15.500 41 15.500 32zM26.500 32a5.500 5.500 0 1 0 11 0a5.500 5.500 0 1 0-11 0z" fill="#f48fb8" />
      <path d="M20 24l3-2M40 21l3 2M44 36l-1 3M25 43l3 1M38 44l3-1M19 34l-2 2M30 17l3 1" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M33 18l2-1M45 30l3 1M22 40l-1 3" stroke="#4aa3df" strokeWidth="2" strokeLinecap="round" fill="none" />
    </>
  ),
  // a cupcake
  "ticks-50": (
    <>
      <path d="M17 33h30l-4 17H21z" fill="#4aa3df" stroke="#2f86c0" strokeWidth="1.300" strokeLinejoin="round" />
      <path d="M25 34l1 15M32 34v15M39 34l-1 15" stroke="#2f86c0" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <path d="M15 33c-1-6 4-9 8-8 1-5 7-8 12-6 4 1 6 4 6 6 5 0 8 4 5 8z" fill="#f9b6cf" stroke="#e58aae" strokeWidth="1.300" strokeLinejoin="round" />
      <circle cx="32" cy="15" r="3" fill="#e53a4d" />
      <circle cx="26" cy="29" r="1.400" fill="#2b2b2b" />
      <circle cx="38" cy="29" r="1.400" fill="#2b2b2b" />
      <path d="M29.500 31c1 1.500 4 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // an ice cream cone
  "ticks-100": (
    <>
      <polygon points="21,31 43,31 32,53" fill="#e8b36b" stroke="#c4833a" strokeWidth="1.400" strokeLinejoin="round" />
      <path d="M25 38l10 10M32 33l-6 10M39 38l-9 12M28 33l11 16" stroke="#c4833a" strokeWidth="1.200" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="25" r="12" fill="#f9b6cf" stroke="#e58aae" strokeWidth="1.300" />
      <path d="M20 29c1 4 5 5 12 5s11-1 12-5c-3 2-8 3-12 3s-9-1-12-3z" fill="#fff0d0" stroke="#e8b36b" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="32" cy="12" r="3" fill="#e53a4d" />
      <circle cx="27" cy="23" r="1.500" fill="#2b2b2b" />
      <circle cx="37" cy="23" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 26.500c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a slice of cake
  "ticks-200": (
    <>
      <polygon points="14,30 40,36 40,49 14,43" fill="#f3cf8a" stroke="#d6a84f" strokeWidth="1.300" strokeLinejoin="round" />
      <polygon points="40,36 53,28 53,41 40,49" fill="#e8b868" stroke="#d6a84f" strokeWidth="1.300" strokeLinejoin="round" />
      <polygon points="14,30 27,22 53,28 40,36" fill="#f9b6cf" stroke="#e58aae" strokeWidth="1.300" strokeLinejoin="round" />
      <path d="M14 37l26 6M40 42l13-8" stroke="#fff0d0" strokeWidth="2.200" strokeLinecap="round" fill="none" />
      <circle cx="34" cy="24" r="3.200" fill="#e53a4d" />
      <path d="M34 21c0-3 2-4 3-4" stroke="#3f9b57" strokeWidth="1.200" strokeLinecap="round" fill="none" />
      <circle cx="22" cy="38" r="1.300" fill="#2b2b2b" />
      <circle cx="30" cy="40" r="1.300" fill="#2b2b2b" />
      <path d="M23 42c1.500 1.500 4 2 6 1" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // a layered cake
  "ticks-365": (
    <>
      <rect x="31" y="12" width="2.600" height="7" rx="1" fill="#4aa3df" />
      <path d="M32.300 7c3 3 2 6 0 6s-3-3 0-6z" fill="#ffb02e" />
      <rect x="23" y="19" width="18" height="10" rx="3" fill="#f9b6cf" stroke="#e58aae" strokeWidth="1.200" />
      <rect x="17" y="28" width="30" height="10" rx="3" fill="#f3cf8a" stroke="#d6a84f" strokeWidth="1.200" />
      <rect x="12" y="37" width="40" height="13" rx="3.500" fill="#b9805a" stroke="#8f5c3a" strokeWidth="1.200" />
      <path d="M17 28v4c0 2 3 2 3 0v-4M26 28v5c0 2 3 2 3 0v-5M36 28v3c0 2 3 2 3 0v-3" fill="#fff0d0" stroke="#fff0d0" strokeWidth="1" strokeLinejoin="round" />
      <path d="M12 41c3 4 6 0 9 3s5-3 9 0 6-3 9 0 5-3 9 0" stroke="#fff0d0" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="28" cy="46" r="1.300" fill="#2b2b2b" />
      <circle cx="36" cy="46" r="1.300" fill="#2b2b2b" />
      <path d="M30 48.500c1 1 3 1 4 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // a sneaker
  "challenge-1": (
    <>
      <path d="M13 38c0-4 2-6 5-7l9-11 5 4c1 5 5 8 11 9 6 1 9 4 9 7z" fill="#ef5b52" stroke="#c9423b" strokeWidth="1.400" strokeLinejoin="round" />
      <path d="M13 38c0-3 1-5 4-6l3 6z" fill="#ffffff" stroke="#c9423b" strokeWidth="1" strokeLinejoin="round" />
      <path d="M26 24l3 4M30 27l3 4M34 31l3 3" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" fill="none" />
      <rect x="11" y="38" width="42" height="7" rx="3.500" fill="#ffffff" stroke="#8a8f9a" strokeWidth="1.300" />
      <path d="M17 41.500h30" stroke="#c7ccd4" strokeWidth="1.200" strokeLinecap="round" fill="none" />
      <circle cx="21" cy="34.500" r="1.200" fill="#2b2b2b" />
      <path d="M23.500 35.500c1 1 2.500 1 3.500 0" stroke="#2b2b2b" strokeWidth="1.100" strokeLinecap="round" fill="none" />
    </>
  ),
  // a water bottle
  "challenge-3": (
    <>
      <rect x="27" y="12" width="10" height="6" rx="2" fill="#ffb02e" stroke="#d98f12" strokeWidth="1.200" />
      <path d="M28 18h8c0 3 6 5 6 10v19c0 3-2 5-5 5H27c-3 0-5-2-5-5V28c0-5 6-7 6-10z" fill="#5db7ef" stroke="#3a93cc" strokeWidth="1.400" strokeLinejoin="round" />
      <path d="M22 33h20v10H22z" fill="#ffffff" fillOpacity="0.350" />
      <path d="M24 38c3-3 5 3 8 0s5 3 8 0" stroke="#ffffff" strokeWidth="1.600" strokeLinecap="round" fill="none" />
      <circle cx="28" cy="29" r="1.400" fill="#2b2b2b" />
      <circle cx="36" cy="29" r="1.400" fill="#2b2b2b" />
      <path d="M29.500 31.500c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // a jump rope
  "challenge-5": (
    <>
      <path d="M19 42C8 30 18 14 32 14s24 16 13 28" stroke="#e8742a" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <rect x="14" y="40" width="8" height="14" rx="4" fill="#4aa3df" stroke="#2f86c0" strokeWidth="1.300" />
      <rect x="42" y="40" width="8" height="14" rx="4" fill="#4aa3df" stroke="#2f86c0" strokeWidth="1.300" />
      <path d="M15 45h6M43 45h6" stroke="#ffffff" strokeWidth="1.600" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="38" r="1.500" fill="#2b2b2b" />
      <circle cx="26" cy="38" r="1.500" fill="#2b2b2b" />
      <path d="M26 42c2 2 6 2 8 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a dumbbell
  "challenge-7": (
    <>
      <rect x="22" y="29" width="20" height="6" rx="3" fill="#9aa3b0" stroke="#707a88" strokeWidth="1.200" />
      <rect x="15" y="21" width="7" height="22" rx="3" fill="#6a5acd" stroke="#4d3fb0" strokeWidth="1.300" />
      <rect x="42" y="21" width="7" height="22" rx="3" fill="#6a5acd" stroke="#4d3fb0" strokeWidth="1.300" />
      <rect x="10" y="25" width="5" height="14" rx="2.500" fill="#8a7be0" stroke="#4d3fb0" strokeWidth="1.300" />
      <rect x="49" y="25" width="5" height="14" rx="2.500" fill="#8a7be0" stroke="#4d3fb0" strokeWidth="1.300" />
      <circle cx="27" cy="32" r="1.200" fill="#2b2b2b" />
      <circle cx="37" cy="32" r="1.200" fill="#2b2b2b" />
    </>
  ),
  // a whistle
  "challenge-10": (
    <>
      <circle cx="16" cy="22" r="5" fill="none" stroke="#9aa3b0" strokeWidth="2.200" />
      <path d="M20 25l5 5" stroke="#9aa3b0" strokeWidth="2.200" strokeLinecap="round" fill="none" />
      <rect x="25" y="25" width="26" height="8" rx="2" fill="#ffb02e" stroke="#d98f12" strokeWidth="1.300" />
      <circle cx="29" cy="39" r="11" fill="#ffc94d" stroke="#d98f12" strokeWidth="1.400" />
      <rect x="31" y="22" width="10" height="4" rx="1.500" fill="#d98f12" />
      <circle cx="29" cy="39" r="3.200" fill="#d98f12" />
      <circle cx="26" cy="37" r="1.300" fill="#2b2b2b" />
      <path d="M45 37c3 1 4 3 5 5" stroke="#d98f12" strokeWidth="1.600" strokeLinecap="round" fill="none" />
    </>
  ),
  // a kettlebell
  "challenge-14": (
    <>
      <path d="M22 28c-4-10 2-16 10-16s14 6 10 16" stroke="#3d4452" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M22 28h20" stroke="#3d4452" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="38" r="15" fill="#4f586a" stroke="#3d4452" strokeWidth="1.300" />
      <ellipse cx="25" cy="31" rx="3.500" ry="2.200" fill="#7b869a" />
      <circle cx="27" cy="38" r="1.500" fill="#ffffff" />
      <circle cx="37" cy="38" r="1.500" fill="#ffffff" />
      <path d="M29.500 42c1.500 1.500 3.500 1.500 5 0" stroke="#ffffff" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a medal on a ribbon
  "challenge-21": (
    <>
      <polygon points="20,12 32,12 38,30 28,34" fill="#e8483f" stroke="#c9342c" strokeWidth="1.200" strokeLinejoin="round" />
      <polygon points="44,12 32,12 26,30 36,34" fill="#4a7fd9" stroke="#3563b8" strokeWidth="1.200" strokeLinejoin="round" />
      <circle cx="32" cy="41" r="11" fill="#ffc933" stroke="#d99a12" strokeWidth="1.500" />
      <circle cx="32" cy="41" r="7.500" fill="none" stroke="#e8ac1c" strokeWidth="1.200" />
      <polygon points="32,35 33.800,39 38,39.400 34.800,42.200 35.800,46.400 32,44.200 28.200,46.400 29.200,42.200 26,39.400 30.200,39" fill="#fff0a8" stroke="#d99a12" strokeWidth="0.800" strokeLinejoin="round" />
    </>
  ),
  // a trophy cup
  "challenge-30": (
    <>
      <path d="M22 20c-8-1-9 9-1 13M42 20c8-1 9 9 1 13" stroke="#e8a81c" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M21 16h22c0 11-3 20-11 20s-11-9-11-20z" fill="#ffc933" stroke="#d99a12" strokeWidth="1.500" strokeLinejoin="round" />
      <rect x="29" y="36" width="6" height="8" fill="#e8ac1c" />
      <rect x="22" y="44" width="20" height="7" rx="2" fill="#8a5a3c" stroke="#6b4129" strokeWidth="1.200" />
      <polygon points="32,20 33.600,24 38,24.400 34.700,27.200 35.700,31.400 32,29.200 28.300,31.400 29.300,27.200 26,24.400 30.400,24" fill="#fff0a8" stroke="#d99a12" strokeWidth="0.800" strokeLinejoin="round" />
    </>
  ),
};
