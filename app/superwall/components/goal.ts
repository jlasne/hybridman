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

/** The headline: her dream, set by her goal, with the program length or the payoff in the serif. Positive lines only. */
export function headline(g: Goal): { eyebrow: string; lead: string; em: string; sub: string } {
  const inWeeks = `in ${plural(g.weeks, "week")}`;
  const eyebrow =
    g.kind === "race" && g.label ? `Your plan to ${g.label}` :
    g.kind === "target" && g.label ? `Your goal: ${g.label}` :
    g.hybrid ? "Your hybrid plan" : "Your strength plan";
  if (g.kind === "race" && g.label) {
    return { eyebrow, lead: `Cross the ${g.label} finish line strong`, em: inWeeks, sub: "Race-ready engine, strength intact, fresh legs on race day." };
  }
  if (g.kind === "target") {
    switch (g.label) {
      case "Lift heavier": return { eyebrow, lead: "Lift heavier,", em: "week after week", sub: "Every set sized from your last session, so the bar keeps going up." };
      case "Run faster": return { eyebrow, lead: "Run faster", em: "while you build muscle", sub: "Quicker paces and a stronger body, from one plan." };
      case "Run longer": return { eyebrow, lead: "Run longer,", em: "stay strong", sub: "More distance in your legs, your strength kept every week." };
      case "Stay consistent": return { eyebrow, lead: "Show up every week,", em: "see it add up", sub: "Sessions that fit your week, so the habit sticks." };
    }
  }
  if (!g.hybrid) return { eyebrow, lead: "Get stronger and bigger", em: inWeeks, sub: "Heavier lifts and more muscle, planned week by week." };
  return { eyebrow, lead: "Become a Hybridman", em: inWeeks, sub: "Strong, muscular and fit, all from one plan." };
}

/** What she gets, as outcomes (3 lines). */
export function wins(g: Goal): string[] {
  return [
    "Your plan adjusts after every session you log",
    g.kind === "race" ? "Taper and deloads planned, so you peak on race day" : "Deloads planned, so you keep progressing",
    "Coach Diogo's programming, in your pocket",
  ];
}

/** The quiet plan line under the card. */
export const planLine = (g: Goal) =>
  `${plural(g.perWeek, "session")} a week, built from the numbers you entered.`;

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
