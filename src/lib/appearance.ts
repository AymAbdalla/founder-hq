// How HQ looks on this device: a colour theme, and light or dark. Both are plain cookies, so the
// server can put them on <html> before the first paint and nothing flashes. No account data.

export const SCHEME_COOKIE = "hq-scheme";
export const MODE_COOKIE = "hq-theme";

// The first theme is the one a page gets when none is chosen. `bar` is the colour of the side
// menu in light and in dark, for the browser's own bar on a phone.
export const SCHEMES = [
  { id: "graphite", name: "Graphite and yellow", bar: ["#ebebe6", "#0b0c0d"] },
  { id: "ink", name: "Paper and ink", bar: ["#fbf9f2", "#11141c"] },
  { id: "forest", name: "Forest and amber", bar: ["#14342b", "#0a110e"] },
  { id: "berry", name: "Berry", bar: ["#2a1838", "#100b14"] },
] as const;
export type SchemeId = (typeof SCHEMES)[number]["id"];
export const DEFAULT_SCHEME: SchemeId = "graphite";

// "device" is not stored: with no cookie, CSS follows the device's own setting.
export const MODES = [
  { id: "device", name: "Follow my device" },
  { id: "light", name: "Light" },
  { id: "dark", name: "Dark" },
] as const;
export type ModeId = (typeof MODES)[number]["id"];

export function schemeFrom(value: string | undefined): SchemeId {
  return SCHEMES.find((scheme) => scheme.id === value)?.id ?? DEFAULT_SCHEME;
}
export function modeFrom(value: string | undefined): ModeId {
  return value === "light" || value === "dark" ? value : "device";
}
