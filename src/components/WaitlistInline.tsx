"use client";

import { useState } from "react";
import { EMAIL_RE, joinWaitlist } from "@/lib/waitlist";
import styles from "./Waitlist.module.css";

export default function WaitlistInline() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setState("error");
      setError("Enter a valid email.");
      return;
    }
    setState("loading");
    const res = await joinWaitlist({ email, newsletter: true, source: "hero" });
    if (res.ok) setState("done");
    else {
      setState("error");
      setError(res.error ?? "");
    }
  }

  if (state === "done") {
    return (
      <div className={styles.inlineDone} role="status">
        <span className={styles.check} aria-hidden>✓</span>
        <span>
          You&rsquo;re on the list. Early access lands in your inbox on launch day.{" "}
          <a href="#early-access">Tell us your next race</a>
        </span>
      </div>
    );
  }

  return (
    <form className={styles.inline} onSubmit={onSubmit} noValidate>
      <label htmlFor="hero-email" className={styles.srOnly}>
        Email address
      </label>
      <input
        id="hero-email"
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
        aria-describedby="hero-email-msg"
      />
      <button type="submit" className="btn btn-primary" disabled={state === "loading"}>
        {state === "loading" ? "Joining…" : "Get early access"}
      </button>
      <p id="hero-email-msg" className={state === "error" ? styles.err : styles.hint}>
        {state === "error" ? error : "Waitlist + The Hybrid Brief, one email a week. Unsubscribe in one click."}
      </p>
    </form>
  );
}
