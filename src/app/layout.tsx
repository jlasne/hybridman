import type { Metadata, Viewport } from "next";
import { Archivo, Hanken_Grotesk, Instrument_Serif } from "next/font/google";
import "./globals.css";

// Same three families and weights as physiquebydiogo.com
const display = Archivo({ variable: "--font-archivo", subsets: ["latin"], weight: "600" });
const text = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"], weight: ["400", "700"] });
const serif = Instrument_Serif({ variable: "--font-instrument", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: "Hybridman: Muscles & Miles · The hybrid training app by PHYSIQUE by Diogo",
  description:
    "Strength and running in one plan, built on the PHYSIQUE Hybrid Method®. Every session explains why it is there. Join the waitlist for early access.",
  openGraph: {
    title: "Hybridman: Muscles & Miles",
    description: "The hybrid training app by PHYSIQUE by Diogo. Join the waitlist for early access.",
    siteName: "Hybridman",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#000000" };

// Hide [data-reveal] elements until GSAP animates them (skipped for reduced motion)
const antiFlash = `if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('js-anim')`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: antiFlash }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
