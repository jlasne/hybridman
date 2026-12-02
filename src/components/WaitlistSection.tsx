"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { EMAIL_RE, RACE_OPTIONS, joinWaitlist } from "@/lib/waitlist";
import styles from "./Waitlist.module.css";

const PERKS = [
  {
    n: "01",
    title: "Day-one access",
    text: "The app opens to the waitlist first. You get the download link the day it ships.",
  },
  {
    n: "02",
    title: "The Hybrid Brief",
    text: "One email a week: one session, one race on the calendar, one lesson from Diogo.",
  },
  {
    n: "03",
    title: "Race-prep guides",
    text: "Tell us your next race. Get the guide for HYROX, ATHX, DEKA or your marathon.",
  },
];

export default function WaitlistSection() {
  const root = useRef<HTMLElement>(null);
  const [email, setEmail] = useState("");
  const [race, setRace] = useState("");
  const [newsletter, setNewsletter] = useState(true);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.from("[data-reveal]", {
        y: 40,
        opacity: 0,
        duration: 1.2,
        ease: "expo.out",
        stagger: 0.08,
        scrollTrigger: { trigger: el, start: "top 75%" },
      });
    }, el);
    return () => ctx.revert();
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setState("error");
      setError("Enter a valid email.");
      return;
    }
    setState("loading");
    const res = await joinWaitlist({ email, race: race || undefined, newsletter, source: "waitlist-section" });
    if (res.ok) setState("done");
    else {
      setState("error");
      setError(res.error ?? "");
    }
  }

  async function share() {
    const url = window.location.origin;
    try {
      if (navigator.share) await navigator.share({ title: "Hybridman: Muscles & Miles", url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* user closed the share sheet */
    }
  }

  return (
    <section id="early-access" ref={root} className={styles.section}>
      <div className={styles.grid}>
        <div>
          <p className="eyebrow" data-reveal>
            Early access
          </p>
          <h2 className={styles.h2} data-reveal>
            Be first <span className="serif gradient-text">in line.</span>
          </h2>
          <ol className={styles.perks}>
            {PERKS.map((p) => (
              <li key={p.n} data-reveal>
                <span className={styles.perkN}>{p.n}</span>
                <div>
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className={styles.card} data-reveal>
          {state === "done" ? (
            <div className={styles.done} role="status">
              <span className={styles.bigCheck} aria-hidden>✓</span>
              <h3>You&rsquo;re in.</h3>
              <p>
                {newsletter
                  ? "Your spot is saved. The Hybrid Brief and your launch-day invite will land in your inbox."
                  : "Your spot is saved. Your launch-day invite will land in your inbox."}
              </p>
              <button type="button" className="btn btn-ghost" onClick={share}>
                {copied ? "Link copied" : "Share Hybridman with a training partner"}
              </button>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className={styles.form}>
              <div className={styles.field}>
                <label htmlFor="wl-email">Email</label>
                <input
                  id="wl-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@email.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (state === "error") setState("idle");
                  }}
                  aria-invalid={state === "error"}
                />
              </div>

              <fieldset className={styles.field}>
                <legend>Your next race</legend>
                <div className={styles.chips}>
                  {RACE_OPTIONS.map((r) => (
                    <label key={r.value} className={`${styles.chip} ${race === r.value ? styles.chipOn : ""}`}>
                      <input
                        type="radio"
                        name="race"
                        value={r.value}
                        checked={race === r.value}
                        onChange={() => setRace(r.value)}
                      />
                      {r.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className={styles.toggle}>
                <input type="checkbox" checked={newsletter} onChange={(e) => setNewsletter(e.target.checked)} />
                <span className={styles.switch} aria-hidden />
                Send me The Hybrid Brief every week
              </label>

              <button type="submit" className={`btn btn-primary ${styles.submit}`} disabled={state === "loading"}>
                {state === "loading" ? "Joining…" : "Join the waitlist"}
                <span className="arrow" aria-hidden>
                  ↗
                </span>
              </button>
              <p className={state === "error" ? styles.err : styles.hint} role={state === "error" ? "alert" : undefined}>
                {state === "error" ? error : "Unsubscribe in one click, any time."}
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
