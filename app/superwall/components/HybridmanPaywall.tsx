// Hybridman's paywall as a Superwall Framework paywall (public beta): a first port of the app's sign-up paywall
// (app/src/screens/Paywall.tsx, docs/paywall.md v3). Same frame: Diogo's photo, the goal headline, the goal card, the
// quiet plan line, what is included, then a sticky sheet with the 2 plans, the one lime button, the fine print and
// "Continue free for now". Prices come from the store through useProducts(), never from this file.
// Each price arm is its own paywall directory (paywalls/*/config.ts) pointing at its own products; they all render this.
import * as React from "react";
import { useActions, useDevice, useHaptics, useProducts, usePurchase, useVariables } from "superwall/hooks";
import coach from "@/assets/diogo-coach.jpg";
import { headline, trends, num, planLine, readGoal, savePercent } from "./goal";
import "./paywall.css";

const TERMS_URL = "https://hybridman.app/terms";
const PRIVACY_URL = "https://hybridman.app/privacy";

type PlanRef = "yearly" | "monthly";

function money(amount: number, currency: string | undefined): string {
  const v = Math.floor(amount * 100) / 100;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(v);
  } catch {
    return `${v.toFixed(2)} ${currency ?? ""}`.trim();
  }
}

export default function HybridmanPaywall() {
  const { params } = useVariables();
  const { hostPlatform } = useDevice();
  const { getProduct } = useProducts();
  const { purchase, isPurchasing } = usePurchase();
  const { close, restore, openUrl } = useActions();
  const haptics = useHaptics();
  const [plan, setPlan] = React.useState<PlanRef>("yearly");
  const [note, setNote] = React.useState<string>();

  const g = readGoal(params as Record<string, unknown>);
  const h = headline(g);
  const lines = trends(g);
  // The store comes from the product first: each platform build carries only its own ids, and Google Play ids
  // read "subscription:base-plan:offer" while App Store ids have no colon. A preview can report an iPhone for the
  // Android build, so hostPlatform is only the fallback when no product id is known yet.
  const productId = getProduct("yearly")?.productId ?? getProduct("monthly")?.productId ?? "";
  const ios = productId ? !productId.includes(":") : hostPlatform === "ios";

  const store = ios ? "the App Store" : "Google Play";
  const cancelIn = ios ? "Cancel anytime in your iPhone Settings." : "Cancel anytime in Google Play.";

  const yearly = getProduct("yearly")?.variables;
  const monthly = getProduct("monthly")?.variables;
  const yRaw = num(yearly?.rawPrice);
  const mRaw = num(monthly?.rawPrice);
  const sameCurrency = !!yearly?.currencyCode && yearly.currencyCode === monthly?.currencyCode;
  const save = sameCurrency ? savePercent(yRaw, mRaw) : null;
  const chosen = plan === "yearly" ? yearly : monthly;
  const fine = chosen?.price ? `${chosen.price} today, then every ${plan === "yearly" ? "year" : "month"} until you cancel. ${cancelIn}` : null;

  const pick = (p: PlanRef) => {
    if (p === plan) return;
    haptics.selection();
    setPlan(p);
  };
  const buy = async () => {
    haptics.light();
    setNote(undefined);
    // No loading state: the store sheet is the feedback and the SDK owns it
    const r = await purchase(plan);
    if (r.status === "completed") haptics.success(); // the SDK dismisses the paywall and the app opens Today
    else if (r.status === "failed") setNote(`${store[0].toUpperCase()}${store.slice(1)} did not answer. Check your connection and try again.`);
  };
  const doRestore = async () => {
    haptics.light();
    const r = await restore();
    if (r.status === "failed") setNote(`No subscription found on this ${ios ? "Apple Account" : "Google account"}.`);
  };

  return (
    <div className="hm">
      <div className="hm-scroll">
        <div className="hm-hero" aria-hidden="true">
          <img src={coach} alt="" />
          <span className="hm-chip">Programmed by Coach Diogo</span>
        </div>
        <div className="hm-body">
          <header className="hm-head">
            <span className="hm-eyebrow">{h.eyebrow}</span>
            <h1 className="hm-h1">
              {h.lead} <em>{h.em}</em>
            </h1>
            <p className="hm-sub">{h.sub}</p>
          </header>

          <section className="hm-card hm-dream" aria-label={`${lines.map((t) => t.label).join(", ")} rising over ${h.em.replace("in ", "")}`}>
            <div className="hm-graph" aria-hidden="true">
              <svg viewBox="0 0 300 100" preserveAspectRatio="none">
                {lines.map((t, i) => (
                  <path key={t.key} className={`line ${t.key}`} d={t.d} pathLength={1} style={{ animationDelay: `${380 + i * 140}ms` }} />
                ))}
              </svg>
              <span className="start" />
              {lines.map((t, i) => (
                <React.Fragment key={t.key}>
                  <span className={`end ${t.key}`} style={{ top: `${t.endY}%`, animationDelay: `${1300 + i * 140}ms` }} />
                  <span className={`tag ${t.key}`} style={{ top: `${t.endY}%`, animationDelay: `${1300 + i * 140}ms` }}>{t.label}</span>
                </React.Fragment>
              ))}
            </div>
            <div className="hm-axis" aria-hidden="true">
              <span>Today</span>
              <b>Week {g.weeks}</b>
            </div>
            <p className="hm-foot">The shape of a typical plan. Your own numbers stay on your phone.</p>
          </section>

          <p className="hm-proof">{planLine(g)}</p>
          <ul className="hm-incl" aria-label="Included">
            <li>Loads and paces adjust after every session you log</li>
            <li>{g.kind === "race" ? "Deloads and the taper, planned for you" : "Deloads, planned for you"}</li>
            <li>Pain swaps and readiness checks</li>
          </ul>

          <footer className="hm-bfoot">
            <p>Your training and body data stay on this phone.</p>
            <div className="hm-links">
              <button type="button" onClick={doRestore}>Restore purchases</button>
              <button type="button" onClick={() => { haptics.light(); openUrl(TERMS_URL); }}>Terms</button>
              <button type="button" onClick={() => { haptics.light(); openUrl(PRIVACY_URL); }}>Privacy</button>
            </div>
          </footer>
        </div>
      </div>

      <div className="hm-sheet">
        <div className="hm-plans" role="radiogroup" aria-label="Plans">
          <button type="button" role="radio" aria-checked={plan === "yearly"} className={`hm-plan ${plan === "yearly" ? "on" : ""}`} onClick={() => pick("yearly")}>
            {save != null && <span className="hm-save">Save {save}%</span>}
            <span className="pn">Yearly</span>
            {yearly?.price ? (
              <>
                <span className="big">{yearly.price}<small>/year</small></span>
                {yearly.monthlyPrice && <span className="eq">{yearly.monthlyPrice}/mo, billed yearly</span>}
              </>
            ) : <span className="ph" />}
          </button>
          <button type="button" role="radio" aria-checked={plan === "monthly"} className={`hm-plan ${plan === "monthly" ? "on" : ""}`} onClick={() => pick("monthly")}>
            <span className="pn">Monthly</span>
            {monthly?.price ? (
              <>
                <span className="big">{monthly.price}<small>/month</small></span>
                {mRaw != null && <span className="eq">{money(mRaw * 12, monthly.currencyCode)} a year</span>}
              </>
            ) : <span className="ph" />}
          </button>
        </div>
        <button type="button" className="hm-cta" onClick={buy} disabled={isPurchasing || !chosen?.price}>
          Start my plan
        </button>
        {note ? <p className="hm-note" role="status">{note}</p> : fine && <p className="hm-fine">{fine}</p>}
        <button type="button" className="hm-skip" onClick={() => { haptics.light(); close(); }}>
          Continue free for now
        </button>
      </div>
    </div>
  );
}
