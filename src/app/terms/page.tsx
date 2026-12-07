import type { Metadata } from "next";
import LegalPage, { readLegal } from "@/components/LegalPage";

// Indexed only once the [PLACEHOLDERS] in docs/legal/terms.md are filled in.
export const metadata: Metadata = {
  title: "Terms of Use",
  description: "The terms for using the Hybridman: muscles & miles app and its subscriptions.",
  alternates: { canonical: "/terms" },
  robots: readLegal("terms").draft ? { index: false, follow: true } : undefined,
};

export default function Page() {
  return <LegalPage name="terms" />;
}
