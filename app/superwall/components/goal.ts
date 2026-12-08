// What this paywall knows about the member: the placement params the app sends (app/src/engine/superwall.ts
// paywallParams), read defensively because the host fills them. The app sends 5 fields and nothing else:
//   plan_mode          "hybrid" | "strength"
//   goal_kind          "race" | "target" | "block"
//   goal_label         "HYROX", "10 km", "Lift heavier", or "" (a body goal stays private)
//   weeks              program length in plan weeks (1 to 52)
//   sessions_per_week  1 to 7
// Trade-off (docs/paywall.md "Superwall setup"): the in-app paywall's goal card shows her own numbers (name, goal date,
// maxes now -> projected, 5 km time, goal weight). Those never leave the phone, so this version sells the goal and the
// program length instead, and the goal card draws the line without numbers.

export interface Goal {
  kind: "race" | "target" | "block";
  label: string;
  weeks: number;
  perWeek: number;
  hybrid: boolean;
}

const int = (v: unknown, lo: number, hi: number, dflt: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt;
};
const str = (v: unknown, max = 40): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function readGoal(params: Record<string, unknown> | undefined | null): Goal {
  const p = params ?? {};
  const k = str(p.goal_kind);
  return {
    kind: k === "race" || k === "target" ? k : "block",
    label: str(p.goal_label),
    weeks: int(p.weeks, 1, 52, 12),
    perWeek: int(p.sessions_per_week, 1, 7, 3),
    hybrid: str(p.plan_mode) !== "strength",
  };
}


/** The headline (founder copy, Dec 8, 2026): the dream, set by her goal. "Become a Hybridman" in the eyebrow, one
 *  subtitle for everyone. Positive lines only, no program length. */
export function headline(g: Goal): { eyebrow: string; lead: string; em: string; sub: string } {
  const eyebrow = "Become a Hybridman";
  const sub = "Smart training that adapts to you, plus a food tracker to fuel it.";
  if (g.kind === "race") return { eyebrow, lead: "Show up to competitions", em: "at your best", sub };
  if (g.kind === "target" && g.label === "Lift heavier") return { eyebrow, lead: "Lift heavier,", em: "week after week", sub };
  if (g.kind === "target" && (g.label === "Run faster" || g.label === "Run longer")) return { eyebrow, lead: "Run faster and further,", em: "stay strong", sub };
  return { eyebrow, lead: "Look like an athlete.", em: "Perform like one.", sub };
}


/** "Save 44%": from the 2 store prices, same currency only, and only when the yearly plan really costs less. */
export function savePercent(yearly: number | undefined, monthly: number | undefined): number | null {
  if (!yearly || !monthly) return null;
  const full = monthly * 12;
  if (full <= yearly) return null;
  return Math.floor(((full - yearly) / full) * 100);
}

export const num = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
