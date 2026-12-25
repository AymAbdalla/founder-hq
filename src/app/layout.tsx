import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import "./styles/views.css";
import "./styles/board.css";
import "./styles/calendar.css";
import "./styles/flow.css";
import "./styles/notes.css";
import "./styles/focus.css";
import "./styles/stats.css";
import "./styles/import.css";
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

export const viewport: Viewport = { themeColor: "#101a33" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // The theme switch stores "light" or "dark" in a cookie. With no cookie, CSS follows the device.
  const saved = (await cookies()).get("hq-theme")?.value;
  const theme = saved === "light" || saved === "dark" ? saved : undefined;
  return (
    <html lang="en" data-theme={theme}>
      <body>{children}</body>
    </html>
  );
}
