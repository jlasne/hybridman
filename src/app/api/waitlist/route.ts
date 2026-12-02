import { NextResponse } from "next/server";
import { EMAIL_RE, RACE_OPTIONS } from "@/lib/waitlist";

// Waitlist + newsletter capture.
// TODO: connect the email provider (to be chosen) so sign-ups are stored and tagged
// with `race`, `newsletter` and `source`. Until then this endpoint only validates.
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json({ ok: false, error: "Enter a valid email." }, { status: 400 });
  }

  const race = RACE_OPTIONS.some((r) => r.value === body.race) ? String(body.race) : undefined;
  const newsletter = body.newsletter !== false;
  const source = body.source === "waitlist-section" ? "waitlist-section" : "hero";

  console.info("[waitlist] sign-up", { race, newsletter, source });

  return NextResponse.json({ ok: true });
}
