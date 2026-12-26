import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { MODE_COOKIE, SCHEME_COOKIE, SCHEMES, modeFrom, schemeFrom } from "@/lib/appearance";
import "./globals.css";
import "./styles/views.css";
import "./styles/board.css";
import "./styles/calendar.css";
import "./styles/flow.css";
import "./styles/notes.css";
import "./styles/focus.css";
import "./styles/stats.css";
import "./styles/import.css";
import "./styles/agents.css";
import "./styles/github.css";
import "./styles/demo.css";
import "./styles/today.css";
import "./styles/daily.css";
import "./styles/achievements.css";
import "./styles/sign-in.css";

export const metadata: Metadata = {
  title: "Founder HQ",
  description: "One place for every project you are building and what each one needs next.",
  // Installed on an iPhone's Home Screen, HQ opens in its own window (spec 3.5).
  appleWebApp: { capable: true, title: "HQ", statusBarStyle: "default" },
  // The browser tab gets the two small pictures; the iPhone Home Screen gets the large one.
  icons: {
    icon: [
      { url: "/icons/icon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

// Headings are set in Bricolage Grotesque, served from HQ itself (src/app/fonts).
const headFont = localFont({ src: "./fonts/bricolage-grotesque.woff2", variable: "--font-head", weight: "200 800", display: "swap" });

async function appearance() {
  const jar = await cookies();
  return { scheme: schemeFrom(jar.get(SCHEME_COOKIE)?.value), mode: modeFrom(jar.get(MODE_COOKIE)?.value) };
}

// The browser's own bar on a phone takes the colour of the top bar, in light and in dark.
export async function generateViewport(): Promise<Viewport> {
  const { scheme, mode } = await appearance();
  const [light, dark] = SCHEMES.find((option) => option.id === scheme)?.bar ?? SCHEMES[0].bar;
  if (mode === "light") return { themeColor: light };
  if (mode === "dark") return { themeColor: dark };
  return { themeColor: [{ media: "(prefers-color-scheme: light)", color: light }, { media: "(prefers-color-scheme: dark)", color: dark }] };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Settings stores the colour theme and "light" or "dark" in cookies. With no light or dark
  // cookie, CSS follows the device.
  const { scheme, mode } = await appearance();
  return (
    <html lang="en" data-scheme={scheme} data-theme={mode === "device" ? undefined : mode} className={headFont.variable}>
      <body>{children}</body>
    </html>
  );
}
