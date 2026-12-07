import type { Metadata } from "next";
import LegalPage, { readLegal } from "@/components/LegalPage";

// Indexed only once the [PLACEHOLDERS] in docs/legal/privacy.md are filled in.
export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How the Hybridman: muscles & miles app handles your data.",
  alternates: { canonical: "/privacy" },
  robots: readLegal("privacy").draft ? { index: false, follow: true } : undefined,
};

export default function Page() {
  return <LegalPage name="privacy" />;
}
