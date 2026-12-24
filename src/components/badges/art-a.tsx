// Pictures for the families: done, days, streak, high. Each is a fragment of plain SVG shapes in a 64 by 64 box.
export const ART_A: Record<string, React.ReactNode> = {
  // a seed
  "done-1": (
    <>
      <path d="M14 48c0-6 8-9 18-9s18 3 18 9z" fill="#8a5a3c" />
      <ellipse cx="32" cy="31" rx="9" ry="12" fill="#c8944f" stroke="#8a5a2c" strokeWidth="1.5" transform="rotate(18 32 31)" />
      <path d="M30 22c-2 3-3 6-3 9" stroke="#e6bd80" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="29" cy="32" r="1.5" fill="#2b2b2b" />
      <circle cx="36" cy="33" r="1.5" fill="#2b2b2b" />
      <path d="M30 36c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </>
  ),
  // a sprout
  "done-5": (
    <>
      <circle cx="32" cy="42" r="10" fill="#a8744c" stroke="#7a4f2f" strokeWidth="1.5" />
      <path d="M32 33V22" stroke="#3f9b57" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M32 24c-1-6-6-9-11-8 0 6 5 10 11 8z" fill="#6fcf88" stroke="#3f9b57" strokeWidth="1.2" />
      <path d="M32 22c1-6 6-9 11-8 0 6-5 10-11 8z" fill="#4fb66d" stroke="#3f9b57" strokeWidth="1.2" />
      <circle cx="28" cy="41" r="1.5" fill="#2b2b2b" />
      <circle cx="36" cy="41" r="1.5" fill="#2b2b2b" />
      <path d="M29.500 45c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </>
  ),
  // a seedling in a pot
  "done-10": (
    <>
      <path d="M32 36V26" stroke="#3f9b57" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <path d="M32 30c-2-6-8-7-12-5 1 6 7 8 12 5z" fill="#6fcf88" stroke="#3f9b57" strokeWidth="1.200" />
      <path d="M32 27c1-6 7-9 12-7-1 6-6 9-12 7z" fill="#4fb66d" stroke="#3f9b57" strokeWidth="1.200" />
      <path d="M32 26c-1-4 0-7 2-9 2 2 2 6-2 9z" fill="#8fe0a4" stroke="#3f9b57" strokeWidth="1.200" />
      <rect x="18" y="34" width="28" height="5" rx="2" fill="#d97b4a" stroke="#a9532b" strokeWidth="1.200" />
      <path d="M20 39h24l-3 12H23z" fill="#e8895a" stroke="#a9532b" strokeWidth="1.200" strokeLinejoin="round" />
      <circle cx="28" cy="44" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="44" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 47c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a flower bud
  "done-25": (
    <>
      <path d="M32 50V32" stroke="#3f9b57" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M32 46c-1-5-6-7-11-6 1 5 6 8 11 6z" fill="#5cc277" stroke="#3f9b57" strokeWidth="1.200" />
      <path d="M32 40c1-4 5-6 9-5-1 4-5 7-9 5z" fill="#6fcf88" stroke="#3f9b57" strokeWidth="1.200" />
      <path d="M32 34c-7 0-9-7-7-12 3-4 11-4 14 0 2 5 0 12-7 12z" fill="#f48fb1" stroke="#c2527a" strokeWidth="1.500" />
      <path d="M32 33c-3-4-3-9 0-13 3 4 3 9 0 13z" fill="#f8b4cb" stroke="#c2527a" strokeWidth="1" />
      <path d="M26 34c2 3 10 3 12 0-1 3-3 4-6 4s-5-1-6-4z" fill="#4fb66d" stroke="#3f9b57" strokeWidth="1" />
      <circle cx="29" cy="27" r="1.200" fill="#2b2b2b" />
      <circle cx="35" cy="27" r="1.200" fill="#2b2b2b" />
      <path d="M30.500 29.500c1 1 2 1 3 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // a flower in bloom
  "done-50": (
    <>
      <path d="M32 38V52" stroke="#3f9b57" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M32 48c-1-4-6-6-10-4 1 4 6 6 10 4z" fill="#5cc277" stroke="#3f9b57" strokeWidth="1.200" />
      <circle cx="32" cy="17" r="6" fill="#ff8fab" stroke="#d1527a" strokeWidth="1.200" />
      <circle cx="43" cy="25" r="6" fill="#ff8fab" stroke="#d1527a" strokeWidth="1.200" />
      <circle cx="39" cy="37" r="6" fill="#ff8fab" stroke="#d1527a" strokeWidth="1.200" />
      <circle cx="25" cy="37" r="6" fill="#ff8fab" stroke="#d1527a" strokeWidth="1.200" />
      <circle cx="21" cy="25" r="6" fill="#ff8fab" stroke="#d1527a" strokeWidth="1.200" />
      <circle cx="32" cy="29" r="9" fill="#ffd34d" stroke="#d99a1f" strokeWidth="1.200" />
      <circle cx="29" cy="28" r="1.500" fill="#2b2b2b" />
      <circle cx="35" cy="28" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 31.500c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a young tree
  "done-100": (
    <>
      <path d="M16 50c4-3 28-3 32 0z" fill="#7fd18f" />
      <path d="M30 50l1-14h3l1 14z" fill="#a8744c" stroke="#7a4f2f" strokeWidth="1.200" strokeLinejoin="round" />
      <circle cx="32" cy="27" r="12" fill="#4fb66d" stroke="#2f8a4d" strokeWidth="1.500" />
      <circle cx="26" cy="22" r="3" fill="#6fcf88" />
      <circle cx="28" cy="27" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="27" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 31c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a tall tree
  "done-250": (
    <>
      <path d="M26 52l2-24h8l2 24z" fill="#a8744c" stroke="#7a4f2f" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M32 40l-6-5M32 36l6-5" stroke="#7a4f2f" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="22" cy="26" r="9" fill="#3f9b57" stroke="#2a7a40" strokeWidth="1.200" />
      <circle cx="42" cy="26" r="9" fill="#3f9b57" stroke="#2a7a40" strokeWidth="1.200" />
      <circle cx="32" cy="19" r="11" fill="#4fb66d" stroke="#2a7a40" strokeWidth="1.200" />
      <circle cx="32" cy="29" r="8" fill="#4fb66d" />
      <circle cx="28" cy="20" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="20" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 24c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // an apple tree full of fruit
  "done-500": (
    <>
      <path d="M28 52l1-14h6l1 14z" fill="#a8744c" stroke="#7a4f2f" strokeWidth="1.200" strokeLinejoin="round" />
      <ellipse cx="32" cy="27" rx="19" ry="14" fill="#4fb66d" stroke="#2a7a40" strokeWidth="1.500" />
      <circle cx="21" cy="26" r="3.500" fill="#e5484d" stroke="#a82a2f" strokeWidth="1" />
      <circle cx="43" cy="26" r="3.500" fill="#e5484d" stroke="#a82a2f" strokeWidth="1" />
      <circle cx="27" cy="36" r="3.500" fill="#e5484d" stroke="#a82a2f" strokeWidth="1" />
      <circle cx="38" cy="35" r="3.500" fill="#e5484d" stroke="#a82a2f" strokeWidth="1" />
      <circle cx="32" cy="16" r="3.500" fill="#e5484d" stroke="#a82a2f" strokeWidth="1" />
      <circle cx="28" cy="25" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="25" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 29c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a sunrise
  "days-1": (
    <>
      <path d="M32 14v6M16 22l4 4M48 22l-4 4M13 34h5M46 34h5" stroke="#f5a623" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <path d="M20 42a12 12 0 0 1 24 0z" fill="#ffb84d" stroke="#e08a12" strokeWidth="1.500" />
      <rect x="13" y="42" width="38" height="3" rx="1.500" fill="#ff8a65" />
      <path d="M18 49h28M23 53h18" stroke="#ffb199" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <circle cx="28" cy="38" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="38" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 40.500c1.500 1 3.500 1 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a sun
  "days-3": (
    <>
      <path d="M32 12v6M32 46v6M12 32h6M46 32h6M18 18l4 4M42 42l4 4M46 18l-4 4M22 42l-4 4" stroke="#f5a623" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="32" r="12" fill="#ffd34d" stroke="#e8a317" strokeWidth="1.500" />
      <circle cx="27.500" cy="30" r="1.500" fill="#2b2b2b" />
      <circle cx="36.500" cy="30" r="1.500" fill="#2b2b2b" />
      <circle cx="25" cy="34" r="2" fill="#ff9d7a" />
      <circle cx="39" cy="34" r="2" fill="#ff9d7a" />
      <path d="M29 35c1.500 2 4.500 2 6 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a cloud
  "days-7": (
    <>
      <path d="M20 44a9 9 0 0 1-1-18 12 12 0 0 1 23-2 10 10 0 0 1 3 20z" fill="#ffffff" stroke="#7fa6d1" strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 22a8 8 0 0 1 6-4" stroke="#bcd5ee" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="27" cy="34" r="1.500" fill="#2b2b2b" />
      <circle cx="37" cy="34" r="1.500" fill="#2b2b2b" />
      <circle cx="24" cy="38" r="2" fill="#ffb3c1" />
      <circle cx="40" cy="38" r="2" fill="#ffb3c1" />
      <path d="M29.500 37c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a rainbow
  "days-14": (
    <>
      <path d="M13 42a19 19 0 0 1 38 0" stroke="#ef5350" strokeWidth="4" fill="none" />
      <path d="M17 42a15 15 0 0 1 30 0" stroke="#ffb300" strokeWidth="4" fill="none" />
      <path d="M21 42a11 11 0 0 1 22 0" stroke="#66bb6a" strokeWidth="4" fill="none" />
      <path d="M25 42a7 7 0 0 1 14 0" stroke="#42a5f5" strokeWidth="4" fill="none" />
      <path d="M10 46a5 5 0 0 1 1-9 6 6 0 0 1 11 1 4 4 0 0 1 0 8z" fill="#ffffff" stroke="#7fa6d1" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M42 46a4 4 0 0 1 0-8 6 6 0 0 1 11-1 5 5 0 0 1 1 9z" fill="#ffffff" stroke="#7fa6d1" strokeWidth="1.500" strokeLinejoin="round" />
      <circle cx="14" cy="42" r="1.200" fill="#2b2b2b" />
      <circle cx="19" cy="42" r="1.200" fill="#2b2b2b" />
      <circle cx="45" cy="42" r="1.200" fill="#2b2b2b" />
      <circle cx="50" cy="42" r="1.200" fill="#2b2b2b" />
    </>
  ),
  // a crescent moon
  "days-30": (
    <>
      <path d="M38 14a18 18 0 1 0 12 28 15 15 0 0 1-12-28z" fill="#ffd966" stroke="#d9a21f" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M44 16l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="#ffb300" />
      <circle cx="26" cy="31" r="1.500" fill="#2b2b2b" />
      <path d="M24 37c2 2 5 3 8 2" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
      <circle cx="23" cy="36" r="2" fill="#ff9d7a" />
    </>
  ),
  // a star
  "days-60": (
    <>
      <polygon points="32,12 38,26 53,27 41,37 45,52 32,44 19,52 23,37 11,27 26,26" fill="#ffd34d" stroke="#e8a317" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="28" cy="33" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="33" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 37c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a comet
  "days-100": (
    <>
      <path d="M14 14c10 2 20 8 26 16l-8 6C26 28 20 20 14 14z" fill="#ffb74d" stroke="#e08a12" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M12 26c8 2 14 6 19 12l-5 4c-5-6-10-10-14-16z" fill="#ffd34d" stroke="#e8a317" strokeWidth="1" strokeLinejoin="round" />
      <path d="M26 12c6 3 11 7 14 11l-5 3c-2-5-5-9-9-14z" fill="#ffd34d" stroke="#e8a317" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="40" cy="38" r="11" fill="#9fb4e8" stroke="#5a73c4" strokeWidth="1.500" />
      <circle cx="36" cy="36" r="1.500" fill="#2b2b2b" />
      <circle cx="44" cy="36" r="1.500" fill="#2b2b2b" />
      <path d="M37.500 41c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a planet with a ring
  "days-200": (
    <>
      <ellipse cx="32" cy="32" rx="22" ry="7" fill="none" stroke="#f0a04b" strokeWidth="3" transform="rotate(-20 32 32)" />
      <circle cx="32" cy="32" r="13" fill="#b79cf0" stroke="#7a5cc4" strokeWidth="1.500" />
      <path d="M20 36c8 3 16 2 24-4" stroke="#8f72d6" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M14 38c6 3 13 3 19 1" stroke="#f0a04b" strokeWidth="3" strokeLinecap="round" fill="none" transform="rotate(-20 32 32)" />
      <circle cx="28" cy="28" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="28" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 31.500c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a lit match
  "streak-2": (
    <>
      <path d="M32 12c6 6 8 10 6 14-1 2-3 3-6 3s-5-1-6-3c-2-4 0-8 6-14z" fill="#ff8a3d" stroke="#d9591a" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M32 19c3 3 4 5 3 7-1 1-2 2-3 2s-2-1-3-2c-1-2 0-4 3-7z" fill="#ffd34d" />
      <rect x="29" y="30" width="6" height="21" rx="3" fill="#e0b27a" stroke="#a9763a" strokeWidth="1.200" />
      <ellipse cx="32" cy="30" rx="5" ry="4.500" fill="#e5484d" stroke="#a82a2f" strokeWidth="1.200" />
      <circle cx="30.500" cy="30" r="1" fill="#2b2b2b" />
      <circle cx="33.500" cy="30" r="1" fill="#2b2b2b" />
    </>
  ),
  // a candle
  "streak-3": (
    <>
      <path d="M32 12c5 5 6 8 5 11-1 2-3 3-5 3s-4-1-5-3c-1-3 0-6 5-11z" fill="#ff8a3d" stroke="#d9591a" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M32 18c2 2 3 4 2 6-1 1-1 1-2 1s-1 0-2-1c-1-2 0-4 2-6z" fill="#ffd34d" />
      <path d="M32 26v4" stroke="#5a4a42" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <path d="M22 32a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H25a3 3 0 0 1-3-3z" fill="#fff4d6" stroke="#d2a74a" strokeWidth="1.500" />
      <path d="M22 35c3 4 5-1 8 3s6-2 8 2 3-2 4 0v-8H22z" fill="#ffe08a" />
      <circle cx="28" cy="43" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="43" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 46.500c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a lantern
  "streak-5": (
    <>
      <path d="M25 20a7 7 0 0 1 14 0" stroke="#6b5b4d" strokeWidth="2" strokeLinecap="round" fill="none" />
      <rect x="24" y="19" width="16" height="5" rx="2" fill="#7a6a5c" />
      <path d="M22 27a4 4 0 0 1 4-3h12a4 4 0 0 1 4 3l1 16a3 3 0 0 1-3 3H24a3 3 0 0 1-3-3z" fill="#ffe08a" stroke="#7a6a5c" strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 28c3 3 4 5 3 7-1 2-5 2-6 0-1-2 0-4 3-7z" fill="#ff8a3d" />
      <path d="M32 31c1.500 1.500 2 2.500 1.500 3.500-.5 1-2.500 1-3 0-.5-1 0-2 1.500-3.500z" fill="#ffd34d" />
      <rect x="22" y="45" width="20" height="5" rx="2" fill="#7a6a5c" />
      <circle cx="28" cy="39" r="1.200" fill="#2b2b2b" />
      <circle cx="36" cy="39" r="1.200" fill="#2b2b2b" />
      <path d="M30 42c1 1 3 1 4 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // a campfire
  "streak-7": (
    <>
      <path d="M32 13c8 7 11 13 9 19-1 4-5 6-9 6s-8-2-9-6c-2-6 1-12 9-19z" fill="#ff8a3d" stroke="#d9591a" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M32 24c5 4 6 8 5 11-1 2-3 3-5 3s-4-1-5-3c-1-3 0-7 5-11z" fill="#ffd34d" />
      <path d="M14 47l30-8" stroke="#8a5a3c" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M50 47L20 39" stroke="#a8744c" strokeWidth="6" strokeLinecap="round" fill="none" />
      <circle cx="30" cy="32" r="1.200" fill="#2b2b2b" />
      <circle cx="35" cy="32" r="1.200" fill="#2b2b2b" />
      <path d="M30.500 35c1 1 3 1 4 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
    </>
  ),
  // a torch
  "streak-10": (
    <>
      <path d="M32 11c7 6 9 11 7 16-1 3-4 4-7 4s-6-1-7-4c-2-5 0-10 7-16z" fill="#ff8a3d" stroke="#d9591a" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M32 19c4 3 5 6 4 8-1 2-2 2-4 2s-3 0-4-2c-1-2 0-5 4-8z" fill="#ffd34d" />
      <path d="M24 31h16l-3 8H27z" fill="#6b5b4d" stroke="#4a3d33" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M26 34h12" stroke="#a89886" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <path d="M29 39h6l1 12a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3z" fill="#a8744c" stroke="#7a4f2f" strokeWidth="1.200" strokeLinejoin="round" />
      <circle cx="30.500" cy="45" r="1" fill="#2b2b2b" />
      <circle cx="33.500" cy="45" r="1" fill="#2b2b2b" />
    </>
  ),
  // a fireplace
  "streak-14": (
    <>
      <rect x="13" y="16" width="38" height="36" rx="3" fill="#c96a4a" stroke="#8f3f27" strokeWidth="1.500" />
      <path d="M13 28h38M13 40h38M24 16v12M40 16v12M18 28v12M32 28v12M46 28v12M24 40v12M40 40v12" stroke="#8f3f27" strokeWidth="1" fill="none" />
      <path d="M21 52V32a11 11 0 0 1 22 0v20z" fill="#3a2d2a" stroke="#2b2b2b" strokeWidth="1.200" />
      <path d="M32 31c5 4 7 8 6 12-1 3-3 4-6 4s-5-1-6-4c-1-4 1-8 6-12z" fill="#ff8a3d" />
      <path d="M32 38c3 2 4 5 3 7-1 1-2 2-3 2s-2-1-3-2c-1-2 0-5 3-7z" fill="#ffd34d" />
      <path d="M23 50l18-4" stroke="#a8744c" strokeWidth="3" strokeLinecap="round" fill="none" />
    </>
  ),
  // a lighthouse
  "streak-21": (
    <>
      <path d="M8 24l10 3M56 24l-10 3M10 17l8 6M54 17l-8 6" stroke="#ffd34d" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <path d="M26 52l3-26h6l3 26z" fill="#ffffff" stroke="#c0453f" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M27.500 40l9-0 1 6-11 0zM28.500 31h7l.5 4h-8z" fill="#e5484d" />
      <rect x="27" y="22" width="10" height="5" rx="1" fill="#6b7a8f" />
      <rect x="28" y="16" width="8" height="6" rx="1" fill="#ffd34d" stroke="#d9a21f" strokeWidth="1.200" />
      <path d="M27 16l5-5 5 5z" fill="#e5484d" stroke="#a82a2f" strokeWidth="1.200" strokeLinejoin="round" />
      <rect x="22" y="51" width="20" height="3" rx="1.500" fill="#6b7a8f" />
      <circle cx="30.500" cy="44" r="1" fill="#2b2b2b" />
      <circle cx="33.500" cy="44" r="1" fill="#2b2b2b" />
    </>
  ),
  // fireworks
  "streak-30": (
    <>
      <path d="M32 32V12M32 32l14-14M32 32h20M32 32l14 14M32 32v20M32 32L18 46M32 32H12M32 32L18 18" stroke="#ff5c8a" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="12" r="2.500" fill="#ffd34d" />
      <circle cx="46" cy="18" r="2.500" fill="#4fc3f7" />
      <circle cx="52" cy="32" r="2.500" fill="#ffd34d" />
      <circle cx="46" cy="46" r="2.500" fill="#4fc3f7" />
      <circle cx="32" cy="52" r="2.500" fill="#ffd34d" />
      <circle cx="18" cy="46" r="2.500" fill="#4fc3f7" />
      <circle cx="12" cy="32" r="2.500" fill="#ffd34d" />
      <circle cx="18" cy="18" r="2.500" fill="#4fc3f7" />
      <circle cx="32" cy="32" r="5" fill="#ffd34d" stroke="#e8a317" strokeWidth="1.200" />
      <circle cx="30.500" cy="31.500" r="1" fill="#2b2b2b" />
      <circle cx="33.500" cy="31.500" r="1" fill="#2b2b2b" />
      <path d="M30.500 34c.5.5 2.500.5 3 0" stroke="#2b2b2b" strokeWidth="1" strokeLinecap="round" fill="none" />
    </>
  ),
  // a hiking boot
  "high-1": (
    <>
      <path d="M22 14h12l1 16c3 2 12 3 16 7 2 2 2 6 0 8H16v-8c0-8 3-13 6-23z" fill="#c8844f" stroke="#8a5429" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M22 14h12l.5 5h-13z" fill="#6b4a33" stroke="#8a5429" strokeWidth="1.200" strokeLinejoin="round" />
      <rect x="14" y="45" width="38" height="6" rx="3" fill="#5a4a42" stroke="#3a2d2a" strokeWidth="1.200" />
      <path d="M25 24l7 2M25 29l8 2M26 34l8 2" stroke="#fff4d6" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="22" cy="40" r="1.500" fill="#2b2b2b" />
      <circle cx="28" cy="41" r="1.500" fill="#2b2b2b" />
      <path d="M22.500 43.500c1.500 1 3.500 1 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a compass
  "high-3": (
    <>
      <circle cx="32" cy="32" r="20" fill="#d9a441" stroke="#9a6e1a" strokeWidth="2" />
      <circle cx="32" cy="32" r="15" fill="#fff8e1" stroke="#9a6e1a" strokeWidth="1.500" />
      <path d="M32 19v3M32 42v3M19 32h3M42 32h3" stroke="#9a6e1a" strokeWidth="2" strokeLinecap="round" fill="none" />
      <polygon points="32,20 36,32 28,32" fill="#e5484d" stroke="#a82a2f" strokeWidth="1" strokeLinejoin="round" />
      <polygon points="32,44 36,32 28,32" fill="#8ea4c0" stroke="#5a7596" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="2" fill="#ffd34d" stroke="#9a6e1a" strokeWidth="1" />
    </>
  ),
  // a backpack
  "high-5": (
    <>
      <path d="M26 17a6 6 0 0 1 12 0" stroke="#7a3f2a" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M19 30a13 13 0 0 1 26 0v19a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4z" fill="#e5844a" stroke="#a9532b" strokeWidth="1.500" />
      <rect x="23" y="39" width="18" height="11" rx="3" fill="#f2a56f" stroke="#a9532b" strokeWidth="1.200" />
      <path d="M32 39v4" stroke="#a9532b" strokeWidth="1.500" strokeLinecap="round" fill="none" />
      <path d="M19 33h-4v10h4M45 33h4v10h-4" stroke="#a9532b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="28" cy="28" r="1.500" fill="#2b2b2b" />
      <circle cx="36" cy="28" r="1.500" fill="#2b2b2b" />
      <path d="M29.500 31.500c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a tent
  "high-10": (
    <>
      <path d="M12 51h40" stroke="#6fae5a" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M32 14L50 51H14z" fill="#f08a4b" stroke="#b35a22" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M32 14l6 37h-6z" fill="#e0733a" />
      <path d="M32 30l-8 21h16z" fill="#5a3a2c" stroke="#3a2418" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M32 30v21" stroke="#3a2418" strokeWidth="1" fill="none" />
      <path d="M32 14l-3-3M32 14l3-3" stroke="#b35a22" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="29" cy="41" r="1.200" fill="#fff4d6" />
      <circle cx="35" cy="41" r="1.200" fill="#fff4d6" />
    </>
  ),
  // a hill with a tree
  "high-20": (
    <>
      <path d="M10 52c4-16 14-22 22-22s18 6 22 22z" fill="#7fd18f" stroke="#3f9b57" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M31 36l1-8h3l1 8z" fill="#a8744c" stroke="#7a4f2f" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="33" cy="22" r="9" fill="#3f9b57" stroke="#2a7a40" strokeWidth="1.200" />
      <circle cx="30" cy="21" r="1.200" fill="#2b2b2b" />
      <circle cx="36" cy="21" r="1.200" fill="#2b2b2b" />
      <path d="M31 24.500c1 1 3 1 4 0" stroke="#2b2b2b" strokeWidth="1.200" strokeLinecap="round" fill="none" />
      <path d="M17 46c2-3 4-3 6 0M40 47c2-3 4-3 6 0" stroke="#3f9b57" strokeWidth="1.500" strokeLinecap="round" fill="none" />
    </>
  ),
  // a snowy mountain
  "high-35": (
    <>
      <path d="M32 52l17-0-9-13z" fill="#8ea4c0" />
      <path d="M12 52L30 16l22 36z" fill="#7b8fb0" stroke="#4f6285" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M30 16l-7 14 4-2 3 4 3-4 4 2z" fill="#ffffff" stroke="#a9bad3" strokeWidth="1.200" strokeLinejoin="round" />
      <path d="M30 16l9 16" stroke="#5f7396" strokeWidth="1.500" fill="none" />
      <circle cx="26" cy="41" r="1.500" fill="#2b2b2b" />
      <circle cx="34" cy="41" r="1.500" fill="#2b2b2b" />
      <path d="M27.500 45c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // a flag on a summit
  "high-50": (
    <>
      <path d="M12 52L28 28l8 10 6-8 12 22z" fill="#9a8cc4" stroke="#5f4f99" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M28 28l-5 8 3-1 2 3 3-3 3 2z" fill="#ffffff" stroke="#b9afd8" strokeWidth="1" strokeLinejoin="round" />
      <path d="M28 28V11" stroke="#6b5b4d" strokeWidth="2.500" strokeLinecap="round" fill="none" />
      <path d="M28 12l14 4-14 5z" fill="#e5484d" stroke="#a82a2f" strokeWidth="1.200" strokeLinejoin="round" />
      <circle cx="26" cy="44" r="1.500" fill="#2b2b2b" />
      <circle cx="34" cy="44" r="1.500" fill="#2b2b2b" />
      <path d="M27.500 47.500c1.500 1.500 3.500 1.500 5 0" stroke="#2b2b2b" strokeWidth="1.300" strokeLinecap="round" fill="none" />
    </>
  ),
  // an eagle
  "high-100": (
    <>
      <path d="M32 24C24 20 16 22 10 30c5-1 9 0 12 3-4 0-7 2-9 6 5-1 10 0 14 4z" fill="#8a5a3c" stroke="#5a3a24" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M32 24c8-4 16-2 22 6-5-1-9 0-12 3 4 0 7 2 9 6-5-1-10 0-14 4z" fill="#8a5a3c" stroke="#5a3a24" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M26 30c0-6 3-10 6-10s6 4 6 10l-2 14h-8z" fill="#a8744c" stroke="#5a3a24" strokeWidth="1.500" strokeLinejoin="round" />
      <circle cx="32" cy="24" r="7" fill="#ffffff" stroke="#c9b9a6" strokeWidth="1.200" />
      <path d="M29.500 28l2.500 5 2.500-5z" fill="#ffb300" stroke="#d9891a" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="29.500" cy="23" r="1.500" fill="#2b2b2b" />
      <circle cx="34.500" cy="23" r="1.500" fill="#2b2b2b" />
      <path d="M29 44l-2 5M35 44l2 5" stroke="#ffb300" strokeWidth="2" strokeLinecap="round" fill="none" />
    </>
  ),
};
