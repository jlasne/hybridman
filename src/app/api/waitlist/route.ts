import { NextResponse } from "next/server";
import { EMAIL_RE } from "@/lib/waitlist";

// Waitlist + newsletter capture.
// TODO: connect Mailcheap (newsletter, 2 emails a week) so sign-ups are stored and tagged with `source`.
// Until then this endpoint only validates.
const SOURCES = ["hero", "newsletter", "journal", "splits"];

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
  }
  const source = SOURCES.includes(String(body.source)) ? String(body.source) : "hero";

  console.info("[waitlist] sign-up", { source });
  return NextResponse.json({ ok: true });
}
