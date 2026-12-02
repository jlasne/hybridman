"use client";

import { useRef, useState } from "react";
import { EMAIL_RE, RACE_OPTIONS, joinWaitlist } from "@/lib/waitlist";
import { Roll } from "./Btn";

export default function EarlyAccessForm() {
  const [email, setEmail] = useState("");
  const [race, setRace] = useState("");
  const [newsletter, setNewsletter] = useState(true);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const outcome = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setState("error");
      setError("Enter a valid email address.");
      return;
    }
    setState("loading");
    const res = await joinWaitlist({ email, race: race || undefined, newsletter, source: "waitlist-section" });
    if (!res.ok) {
      setState("error");
      setError(res.error ?? "Something went wrong. Try again.");
      return;
    }
    setState("done");
    // Focus the confirmation for screen readers, then run the title shine once
    requestAnimationFrame(() => {
      outcome.current?.focus();
      setTimeout(() => title.current?.classList.add("is-shine"), 120);
    });
  }

  if (state === "done") {
    return (
      <div className="early__form outcome" ref={outcome} tabIndex={-1} role="status">
        <h3 className="shine-title" ref={title}>
          You&rsquo;re in.
        </h3>
        <p>
          {newsletter
            ? "Your spot is saved. The Hybrid Brief and your launch-day invite will land in your inbox."
            : "Your spot is saved. Your launch-day invite will land in your inbox."}
        </p>
      </div>
    );
  }

  return (
    <form className="early__form" onSubmit={onSubmit} noValidate data-reveal>
      <div className="q">
        <label className="q__label" htmlFor="ea-email">
          <span className="q__n">01</span>
          <span>Your email</span>
        </label>
        <input
          id="ea-email"
          className="field__input"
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
          aria-describedby="ea-status"
        />
      </div>

      <span className="q__rule" aria-hidden="true" />

      <fieldset className="q">
        <legend className="q__label">
          <span className="q__n">02</span>
          <span>Your next race</span>
        </legend>
        <div className="q__opts">
          {RACE_OPTIONS.map((r) => (
            <label key={r.value} className="opt opt--card">
              <input type="radio" name="race" value={r.value} checked={race === r.value} onChange={() => setRace(r.value)} />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>

      <span className="q__rule" aria-hidden="true" />

      <label className="opt">
        <input type="checkbox" checked={newsletter} onChange={(e) => setNewsletter(e.target.checked)} />
        <span className="opt__dot" aria-hidden="true" />
        <span>Send me The Hybrid Brief: one session, one race and one lesson from Diogo, every week.</span>
      </label>

      <p id="ea-status" className={`form-status ${state === "error" ? "is-error" : ""}`} role={state === "error" ? "alert" : undefined}>
        {state === "error" ? error : ""}
      </p>

      <button type="submit" className="send" disabled={state === "loading"}>
        <Roll>{state === "loading" ? "Joining…" : "Join the Waitlist"}</Roll>
      </button>
    </form>
  );
}
