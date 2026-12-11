import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import JsonLd from "@/components/JsonLd";
import Analytics from "@/components/Analytics";
import { organizationLd, personLd, websiteLd } from "@/lib/seo";

// Same three families and weights as physiquebydiogo.com
// Font files live in ./fonts (latin subset from Google Fonts), so builds never depend on a download
const display = localFont({
  variable: "--font-archivo",
  src: [{ path: "./fonts/archivo-600.woff2", weight: "600" }, { path: "./fonts/archivo-900.woff2", weight: "900" }],
});
const text = localFont({
  variable: "--font-hanken",
  src: [{ path: "./fonts/hanken-400.woff2", weight: "400" }, { path: "./fonts/hanken-700.woff2", weight: "700" }],
});
const serif = localFont({ variable: "--font-instrument", src: [{ path: "./fonts/instrument-serif-400.woff2", weight: "400" }] });

export const metadata: Metadata = {
  metadataBase: new URL("https://www.hybridman.app"),
  // Google Search Console ownership (public token, safe to publish)
  verification: { google: "8GSJxhj4Eqn75hlcZdaYWyn6k6pCulwVQSNYyzw2Q34" },
  title: {
    default: "Hybridman · The home of hybrid racing and training",
    template: "%s · Hybridman",
  },
  description:
    "Guides, free tools and the race calendar for HYROX, ATHX, DEKA and every hybrid race. Plus a free newsletter, 2 emails a week.",
  openGraph: {
    title: "Hybridman · The home of hybrid racing and training",
    description: "Guides, free tools and the race calendar for HYROX and every hybrid race.",
    siteName: "Hybridman",
    type: "website",
    locale: "en_US",
  },
  alternates: { canonical: "/", types: { "text/plain": "/llms.txt" } },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#000000" };

// Hide [data-reveal] elements until GSAP animates them (skipped for reduced motion)
const antiFlash = `if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('js-anim')`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: antiFlash }} />
        <JsonLd data={[organizationLd, websiteLd, personLd]} />
      </head>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
