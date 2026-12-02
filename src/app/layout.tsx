import type { Metadata, Viewport } from "next";
import { Archivo, Hanken_Grotesk, Instrument_Serif } from "next/font/google";
import SmoothScroll from "@/components/SmoothScroll";
import "./globals.css";

const display = Archivo({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "800"],
});

const text = Hanken_Grotesk({
  variable: "--font-text",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const serif = Instrument_Serif({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Hybridman: Muscles & Miles",
  description:
    "The hybrid training app by PHYSIQUE by Diogo. Lift heavy, run far, and know why every session is in your plan. Join the waitlist for early access.",
};

export const viewport: Viewport = {
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${text.variable} ${serif.variable}`}>
        <SmoothScroll />
        {children}
      </body>
    </html>
  );
}
