import type { Metadata, Viewport } from "next";
import { Barlow_Semi_Condensed, Atkinson_Hyperlegible } from "next/font/google";
import "./globals.css";

const barlowSemiCondensed = Barlow_Semi_Condensed({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
});

const atkinsonHyperlegible = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "Stoker — Operations Platform",
  description: "Fuel, steam and ledger operations for Stoker Boilers — office console and foreman field app.",
  applicationName: "Stoker Boilers",
  // app/manifest.ts is auto-linked by Next; named here so the intent is explicit.
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Stoker",
    statusBarStyle: "black-translucent",
  },
};

// viewportFit "cover" lets env(safe-area-inset-*) work on notched phones
// (the field app's bottom nav already pads for it); themeColor tints the
// browser chrome to match the dark shell.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#181B20",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${barlowSemiCondensed.variable} ${atkinsonHyperlegible.variable}`}>
      <body className="antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
