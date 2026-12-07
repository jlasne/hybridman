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

/** The headline: an eyebrow, a lead in caps and its length in the serif. */
export function headline(g: Goal): { eyebrow: string; lead: string; em: string } {
  const len = `in ${plural(g.weeks, "week")}`;
  if (g.kind === "race" && g.label) return { eyebrow: "Your finish line", lead: `Cross the ${g.label} finish line`, em: len };
  if (g.kind === "target" && g.label) return { eyebrow: "Your goal", lead: g.label, em: len };
  if (g.kind === "target") return { eyebrow: "Your goal", lead: "Your goal, planned", em: len };
  return { eyebrow: "Your first block", lead: "Your first block done", em: len };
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
