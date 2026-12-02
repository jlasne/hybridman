"use client";

import { useState } from "react";
import { EMAIL_RE, joinWaitlist } from "@/lib/waitlist";
import { Roll } from "./Btn";

export default function HeroForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setState("error");
      setError("Enter a valid email address.");
      return;
    }
    setState("loading");
    const res = await joinWaitlist({ email, newsletter: true, source: "hero" });
    if (res.ok) setState("done");
    else {
      setState("error");
      setError(res.error ?? "Something went wrong. Try again.");
    }
  }

  if (state === "done") {
    return (
      <p className="hero__done" role="status">
        <span className="hero__check" aria-hidden="true">✓</span>
        You&rsquo;re on the list. We&rsquo;ll email you the day the app opens.
      </p>
    );
  }

  return (
    <form className="hero__form" onSubmit={onSubmit} noValidate>
      <label htmlFor="hero-email" className="sr-only">
        Email address
      </label>
      <input
        id="hero-email"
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
        aria-describedby="hero-msg"
      />
      <button type="submit" className="btn" disabled={state === "loading"}>
        <Roll>{state === "loading" ? "Joining…" : "Get Early Access"}</Roll>
      </button>
      <p id="hero-msg" className={`hero__msg ${state === "error" ? "is-error" : ""}`}>
        {state === "error" ? error : "Waitlist and weekly newsletter. Unsubscribe in one click."}
      </p>
    </form>
  );
}
