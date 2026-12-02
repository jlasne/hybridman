export const RACE_OPTIONS = [
  { value: "hyrox", label: "HYROX" },
  { value: "athx", label: "ATHX" },
  { value: "deka", label: "DEKA" },
  { value: "marathon", label: "Marathon or half" },
  { value: "ocr", label: "Spartan / obstacle race" },
  { value: "none", label: "No race booked yet" },
] as const;

export type WaitlistPayload = {
  email: string;
  race?: string;
  newsletter: boolean;
  source: "hero" | "waitlist-section";
};

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function joinWaitlist(payload: WaitlistPayload): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch("/api/waitlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) return { ok: false, error: data.error ?? "Something went wrong. Try again." };
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error. Try again." };
  }
}
