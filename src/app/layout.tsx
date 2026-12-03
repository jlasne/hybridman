import type { Metadata, Viewport } from "next";
import { Archivo, Hanken_Grotesk, Instrument_Serif } from "next/font/google";
import "./globals.css";
import JsonLd from "@/components/JsonLd";
import { organizationLd, personLd, websiteLd } from "@/lib/seo";

// Same three families and weights as physiquebydiogo.com
const display = Archivo({ variable: "--font-archivo", subsets: ["latin"], weight: ["600", "900"] });
const text = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"], weight: ["400", "700"] });
const serif = Instrument_Serif({ variable: "--font-instrument", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  metadataBase: new URL("https://www.hybridman.app"),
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
      <body>{children}</body>
    </html>
  );
}
