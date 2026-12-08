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

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** The headline: the outcome (become a Hybridman), the program length in the serif, and her goal in the eyebrow. */
export function headline(g: Goal): { eyebrow: string; lead: string; em: string; sub: string } {
  const em = `in ${plural(g.weeks, "week")}`;
  const eyebrow =
    g.kind === "race" && g.label ? `Your plan to ${g.label}` :
    g.kind === "target" && g.label ? `Your goal: ${g.label}` :
    g.hybrid ? "Your hybrid plan" : "Your strength plan";
  if (!g.hybrid) return { eyebrow, lead: "Stronger, more muscle", em, sub: "Strength and size in one plan, balanced every week." };
  return { eyebrow, lead: "Become a Hybridman", em, sub: "Strength, muscle and cardio in one plan, balanced every week." };
}

/** The 3 outcome lines on the card (2 for a strength-only plan). Shapes only: no numbers leave the phone. */
export interface Trend { key: "strength" | "muscle" | "cardio"; label: string; d: string; endY: number }
export function trends(g: Goal): Trend[] {
  // viewBox 0 0 300 100. 3 different curves, not ramps: cardio climbs fastest early, strength keeps climbing, muscle
  // builds slowly then picks up.
  const all: Trend[] = [
    { key: "strength", label: "Strength", d: "M8 90 C 70 40, 140 18, 280 12", endY: 12 },
    { key: "cardio", label: "Cardio", d: "M8 90 C 26 52, 110 40, 280 37", endY: 37 },
    { key: "muscle", label: "Muscle", d: "M8 90 C 120 90, 150 66, 280 62", endY: 62 },
  ];
  return g.hybrid ? all : all.filter((t) => t.key !== "cardio");
}

/** The quiet plan line under the card. */
export const planLine = (g: Goal) =>
  `${plural(g.perWeek, "session")} a week, deloads planned. Built from the numbers you entered.`;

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
