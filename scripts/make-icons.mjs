// Draws the app icon pictures in public/icons/ from one description, so every size matches.
// Run with: node scripts/make-icons.mjs
// The picture is the brand mark: four rounded squares, the last one lit, on the menu's navy.
// Colours are look D's: the rail navy and the mark's lit blue (src/app/globals.css). The dim blue
// is a step lighter than the menu's, so the three dim squares still show at tab size.
import { chromium } from "@playwright/test";

const NAVY = "#101a33";
const DIM = "#4d5f8f";
const LIT = "#8aa8ff";

// inset: gap from the edge to the squares. side: one square. Both as a share of the width.
// The maskable picture keeps the squares inside the middle, because phones crop its edges.
const FULL = { inset: 113 / 512, side: 128 / 512 };
const SAFE = { inset: 144 / 512, side: 101 / 512 };
// The two tab sizes are laid out on whole pixels so they stay sharp.
const ICONS = [
  { file: "icon-16.png", size: 16, inset: 3 / 16, side: 4 / 16 },
  { file: "icon-32.png", size: 32, inset: 7 / 32, side: 8 / 32 },
  { file: "apple-touch-icon.png", size: 180, ...FULL },
  { file: "icon-192.png", size: 192, ...FULL },
  { file: "icon-512.png", size: 512, ...FULL },
  { file: "icon-maskable-512.png", size: 512, ...SAFE },
];

function svg({ size, inset, side }) {
  const near = inset * size;
  const s = side * size;
  const far = size - near - s;
  const r = s * 0.19;
  const square = (x, y, fill) => `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" fill="${fill}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
    `<rect width="${size}" height="${size}" fill="${NAVY}"/>` +
    square(near, near, DIM) + square(far, near, DIM) + square(near, far, DIM) + square(far, far, LIT) +
    `</svg>`
  );
}

const browser = await chromium.launch();
for (const icon of ICONS) {
  const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size }, deviceScaleFactor: 1 });
  await page.goto(`data:image/svg+xml,${encodeURIComponent(svg(icon))}`);
  await page.screenshot({ path: `public/icons/${icon.file}` });
  await page.close();
}
await browser.close();
