import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Colour contrast is measured for every theme in light and in dark, from the real tokens in
// src/app/globals.css. Thresholds are WCAG 2.2 AA: 4.5:1 for text, 3:1 for controls.
// Each token is written once as light-dark(<light>, <dark>), so the dark colours are the same
// whether dark was chosen in Settings or followed from the device.

const css = readFileSync("src/app/globals.css", "utf8");
const SCHEMES = ["graphite", "ink", "forest", "berry"] as const;

// Returns the light and the dark colours declared in the block for one theme.
function tokens(scheme: string): { light: Record<string, string>; dark: Record<string, string> } {
  const start = css.indexOf(`[data-scheme="${scheme}"] {`);
  if (start < 0) throw new Error(`No block for the ${scheme} theme in globals.css`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  const light: Record<string, string> = {};
  const dark: Record<string, string> = {};
  for (const m of css.slice(open + 1, close).matchAll(/--([a-z0-9-]+)\s*:\s*light-dark\(\s*(#[0-9a-fA-F]{6})\s*,\s*(#[0-9a-fA-F]{6})\s*\)\s*;/g)) {
    light[m[1]] = m[2];
    dark[m[1]] = m[3];
  }
  return { light, dark };
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const modes: Record<string, Record<string, string>> = {};
for (const scheme of SCHEMES) {
  const t = tokens(scheme);
  modes[`${scheme} light`] = t.light;
  modes[`${scheme} dark`] = t.dark;
}

for (const [mode, t] of Object.entries(modes)) {
  describe(`contrast, ${mode}`, () => {
    const text: [string, string][] = [
      ["text", "ground"], ["text-2", "ground"], ["text-3", "ground"],
      ["text-2", "ground-2"], ["text-3", "ground-2"],
      ["red", "ground"], ["amber", "ground"], ["green", "ground"],
      ["amber", "amber-tint"], ["green-ink", "green"],
      ["rail-text", "rail"], ["rail-text-2", "rail"],
      ["rail-text", "rail-2"], ["rail-text-2", "rail-2"],
      // Look D (plan slice 54): the page is lightly tinted and tiles sit on it in --ground, so
      // text is measured on the page as well; small text on the accent fill has its own token.
      ["text", "page"], ["text-2", "page"], ["text-3", "page"],
      ["red", "page"], ["amber", "page"], ["green", "page"],
      ["red", "ground-2"], ["green", "green-tint"],
      // The friendly look: the signal colour (the Do next card and its button), the done chip.
      ["signal-ink", "signal"], ["signal-line", "ground"], ["signal-line", "page"], ["signal-line", "ground-2"], ["signal-line", "signal-tint"], ["text-2", "ground"], ["amber", "signal-tint"], ["text", "signal-tint"], ["text-2", "signal-tint"], ["good", "good-tint"], ["good", "ground"], ["green-ink-2", "green"], ["text", "seg-on"], ["text", "green-tint"],
    ];
    for (const [fg, bg] of text) {
      it(`${fg} on ${bg} is at least 4.5:1`, () => {
        expect(t[fg], `--${fg}`).toBeDefined();
        expect(t[bg], `--${bg}`).toBeDefined();
        expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
      });
    }

    // Project colours are drawn as bars and dots (plan slice 32), on the page and on the rail.
    const projectColors = ["blue", "violet", "pink", "orange", "teal", "gold", "brown", "slate"].map((c) => [`pc-${c}`, "ground"]);
    for (const [fg, bg] of [["line-strong", "ground"], ["green", "ground"], ["focus", "ground"], ["line-strong", "page"], ["focus", "page"], ["signal-line", "ground"], ["signal-line", "page"], ["rail-mark", "rail"], ["green", "ground-2"], ...projectColors, ...projectColors.map(([fg]) => [fg, "ground-2"])]) {
      it(`${fg} (control border or fill) on ${bg} is at least 3:1`, () => {
        expect(t[fg], `--${fg}`).toBeDefined();
        expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(3);
      });
    }
  });
}

describe("the themes", () => {
  it("every theme declares the same tokens", () => {
    const names = Object.keys(modes["graphite light"]).sort();
    expect(names.length).toBeGreaterThan(40);
    for (const t of Object.values(modes)) expect(Object.keys(t).sort()).toEqual(names);
  });
  it("Graphite and yellow is the theme a page gets when none is chosen", () => {
    expect(css).toMatch(/:root,\s*\[data-scheme="graphite"\] \{/);
    expect(modes["graphite light"]).toMatchObject({ page: "#f5f5f2", ground: "#ffffff", green: "#1a1c1f", signal: "#ffd43b" });
    expect(modes["graphite dark"]).toMatchObject({ page: "#121315", ground: "#1b1d20", green: "#f4f4f0", signal: "#ffd43b" });
  });
  it("the device decides light or dark unless Settings chose one", () => {
    expect(css).toMatch(/:root \{[^}]*color-scheme: light dark;/);
    expect(css).toMatch(/:root\[data-theme="light"\] \{ color-scheme: light; \}/);
    expect(css).toMatch(/:root\[data-theme="dark"\] \{ color-scheme: dark; \}/);
  });
});
